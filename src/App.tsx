import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  ShoppingBag,
  Package,
  ClipboardList,
  DollarSign,
  UserCheck,
  FileText,
  Search,
  Scan,
  AlertCircle,
  AlertTriangle,
  Bell,
  MessageSquare,
  Share2,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  ChevronDown,
  Database,
  Settings,
  PanelLeft,
  PanelLeftClose,
  Maximize2,
  Minimize2,
  ExternalLink,
  Landmark,
  Lock,
  KeyRound,
  Sparkles,
  Users,
  Smartphone,
  Monitor,
  Globe,
  Building2,
  Tag,
  Plus,
  Cloud,
  RefreshCw,
  Menu,
  X,
  Printer,
  Barcode,
  QrCode,
  Truck,
  Mail,
  Volume2,
  VolumeX,
  LayoutDashboard,
  Award,
  LogOut,
  Gift,
  Info,
  Lightbulb,
  Play,
  ArrowLeft,
  GitBranch,
  Check,
  Wallet,
  HardDrive,
  Send,
  CreditCard,
  HardDriveDownload,
  MessageCircle,
  Calculator,
  Receipt
} from 'lucide-react';
import {
  Product,
  Customer,
  Supplier,
  PaymentMethod,
  Expense,
  AttendanceRecord,
  Transaction,
  User,
  Role,
  StockCountAudit,
  StockAuditLog,
  StockLogEntry,
  CashTransaction,
  RestockRecord,
  StaffCommissionPayout,
  WorkerSalaryPayout,
  StoreLocation,
  OfferDeal,
  OnlineOrder,
  StockTransferRecord,
  WorkerLoan,
  WorkerLoanRepayment,
  FinancingFacility,
  FacilityRepayment,
  BarcodeScanLog,
  SensitiveActionLog,
  SensitiveActionType,
  PurchaseOrder,
  PurchaseReturnRecord,
  StoreSubscriptionProfile,
  DigitalBusinessCard,
  CustomerDepositRecord,
  CustomerComplaint,
  CustomerReturnRecord,
  CustomerReturnItem,
  ReturnRefundMode,
  BusinessTypeId,
  ShopFeaturesConfig,
  BadStockRecord,
  BankAccount,
  RecycleBinEntry,
  ClosedFinancialYear,
} from './types';
import {
  INITIAL_USERS,
  INITIAL_CATEGORIES,
  INITIAL_SUPPLIERS,
  INITIAL_CUSTOMERS,
  INITIAL_PRODUCTS,
  INITIAL_EXPENSES,
  INITIAL_ATTENDANCE,
  INITIAL_TRANSACTIONS,
  INITIAL_CASH_TRANSACTIONS,
  INITIAL_FINANCING_FACILITIES,
  INITIAL_RESTOCK_RECORDS,
  INITIAL_COMMISSION_PAYOUTS,
  INITIAL_WORKER_LOANS,
  INITIAL_STORES,
  INITIAL_OFFERS,
  INITIAL_ONLINE_ORDERS,
  INITIAL_STOCK_TRANSFERS,
  INITIAL_BARCODE_SCAN_LOGS,
  INITIAL_PURCHASE_ORDERS
} from './data/initialData';
import { POSView } from './components/POS/POSView';
import { LowStockPushNotification, LowStockPushAlert, LowStockPushAlertItem } from './components/POS/LowStockPushNotification';
import { InventoryView } from './components/Inventory/InventoryView';
import { PurchasingView } from './components/Inventory/PurchasingView';
import { PhysicalStockCountView } from './components/Inventory/PhysicalStockCountView';
import { ExpensesView } from './components/Expenses/ExpensesView';
import { CashManagementView } from './components/Finance/CashManagementView';
import { CashInHandView } from './components/Finance/CashInHandView';
import { BankAccountsView } from './components/Finance/BankAccountsView';
import { AttendanceView } from './components/Attendance/AttendanceView';
import { ReportsView } from './components/Reports/ReportsView';
import { MySalesView } from './components/Reports/MySalesView';
import { ReceiptModal } from './components/POS/ReceiptModal';
import { AuditLogsView } from './components/Reports/AuditLogsView';
import { DataManagementView } from './components/Settings/DataManagementView';
import { MobileQuickToolsBar, MobileCartSummary } from './components/Tools/MobileQuickToolsBar';
import { PinLoginModal } from './components/Auth/PinLoginModal';
import { OwnerPinPromptModal } from './components/Auth/OwnerPinPromptModal';
import { StaffManagementModal } from './components/Auth/StaffManagementModal';
import { RoleAuthorizationModal, RoleAuthorizationRequest } from './components/Auth/RoleAuthorizationModal';
import { InstallPwaModal } from './components/InstallPwaModal';
import { PhoneDeviceFrame } from './components/PhoneDeviceFrame';
import { ItemHistoryModal } from './components/Inventory/ItemHistoryModal';
import { StoreManagerModal } from './components/Store/StoreManagerModal';
import { MultiBranchUpgradeModal } from './components/Store/MultiBranchUpgradeModal';
import { OnlineStorefrontView } from './components/OnlineStore/OnlineStorefrontView';
import { OnlineOrdersManagerView } from './components/OnlineStore/OnlineOrdersManagerView';
import { CustomersSuppliersView } from './components/Contacts/CustomersSuppliersView';
import { AIAssistantModal } from './components/AI/AIAssistantModal';
import { AiQuickActionId } from './utils/aiLocalQuickHelp';
import { CloudSyncModal } from './components/CloudSync/CloudSyncModal';
import { ConflictResolutionModal } from './components/CloudSync/ConflictResolutionModal';
import { PrintBarcodesUtilityModal } from './components/Inventory/PrintBarcodesUtilityModal';
import { ItemAuditMiniPage } from './components/Inventory/ItemAuditMiniPage';
import { StockAlertNotificationModal } from './components/Inventory/StockAlertNotificationModal';
import { CategoryManagerModal } from './components/Inventory/CategoryManagerModal';
import { ExpenseCategoryManagerModal } from './components/Expenses/ExpenseCategoryManagerModal';
import { CameraStartupPrompt } from './components/Common/CameraStartupPrompt';
import { AppMenuView } from './components/Common/AppMenuView';
import { AboutUsView } from './components/Common/AboutUsView';
import { AppUpdateBanner } from './components/Common/AppUpdateBanner';
import { PWAInstallButton } from './components/Common/PWAInstallButton';
import { useAppUpdate } from './utils/useAppUpdate';
import { LiveClientDemoOverlay } from './components/Demo/LiveClientDemoOverlay';
import { ShopQrShareModal } from './components/Common/ShopQrShareModal';
import { DailyEndOfDaySummaryModal } from './components/Common/DailyEndOfDaySummaryModal';
import { DailyEmailBackupModal } from './components/Settings/DailyEmailBackupModal';
import { MerchantAuthScreen } from './components/Auth/MerchantAuthScreen';
import { StoreOnboardingModal } from './components/Auth/StoreOnboardingModal';
import { SubscriptionPlansModal } from './components/Subscription/SubscriptionPlansModal';
import { SuperAdminSubscribersModal } from './components/Admin/SuperAdminSubscribersModal';
import { SuggestFeatureModal } from './components/Common/SuggestFeatureModal';
import { WhatsAppTemplatesModal } from './components/Common/WhatsAppTemplatesModal';
import { BulkCustomerSmsModal } from './components/Marketing/BulkCustomerSmsModal';
import { CalculatorConverterSuiteModal } from './components/Tools/CalculatorConverterSuiteModal';
import { CompanyCustomizationPayload } from './components/Settings/CompanyOnlineStoreSettingsCard';
import {
  DigitalBusinessCardModal,
  BUSINESS_CARD_STORAGE_KEY,
} from './components/Common/DigitalBusinessCardModal';
import {
  getBackupSettings,
  saveBackupSettings,
  buildAndDispatchStoreBackup,
  dismissBackupBannerForDate,
  isBackupBannerDismissedForDate,
  BACKUP_EMAIL_SENT_EVENT,
  BackupSettings,
} from './lib/gmailService';
import {
  StoreCurrencyCode,
  DEFAULT_STORE_CURRENCY,
  STORE_CURRENCY_EVENT,
  CurrencyProvider,
  formatMoney,
  loadStoreCurrencyLocal,
  normalizeCurrencyCode,
  saveStoreCurrencyLocal,
} from './utils/currency';
import {
  TabKey,
  hasTabPermission,
  hasWorkerPermission,
  hasRole,
  getUserRoles,
  setWorkerRoles,
  canManageStaff,
  canViewGrossProfit,
  canManageSettings,
  canDeleteTransactions,
  canArchiveToRecycleBin,
  canManageExpenses,
  canDeleteExpenses,
  canRestock,
  canPerformStockCountsPermission,
  canUpdateCatalogPrice,
  canEditInventory,
  isShopOwnerRole,
  canViewAllExpensesPermission,
  canViewOwnExpensesPermission,
  isExpenseRecordedByUser,
  isOwnerOnlyFinancialTab,
  canUserAccessTab,
  canViewOwnSalesPermission,
  canViewTodaySalesPermission,
  canViewTodayShiftTotalPermission,
  canViewAllSalesPermission,
  canViewFinancialReportsPermission,
  canViewBankAndTillStatementPermission,
  canManageExpensesPermission,
  isProtectedOwnerAccount,
  isOwnerOnlyPendingSyncItem,
  getRoleBadgeStyle,
  ROLE_CONFIGURATIONS,
  DEFAULT_ROLE_WORKER_PERMISSIONS,
} from './utils/permissions';
import {
  loadAuditLogsFromStorage,
  saveAuditLogsToStorage,
  buildSensitiveActionLog,
  getQualifyingRolesForAction,
  computeProductDiff,
} from './utils/auditLogger';
import { AccessRestrictedView } from './components/Auth/AccessRestrictedView';
import { getEffectiveBranchStatus, isMasterOwnerStore } from './utils/branchLicensing';
import { computeCashInHandSummary, saveCashBalanceSummary } from './utils/cashInHand';
import {
  getScopedSettingKey,
  hydrateUnifiedStoreSettingsFromIDB,
  loadUnifiedStoreSettings,
  mergeStoreSettingsNonEmpty,
  readStoreSettingsFromIDB,
  saveUnifiedStoreSettingsLocal,
  STORE_SETTINGS_UPDATED_EVENT,
} from './utils/storeSettings';
import {
  saveProductToCloud,
  deleteProductFromCloud,
  batchDeleteProductsFromCloud,
  bulkUploadProductsToCloud,
  batchSaveProductsToCloud,
  saveTransactionToCloud,
  batchSaveTransactionsToCloud,
  commitSaleToCloudBatch,
  saveCustomerToCloud,
  deleteCustomerFromCloud,
  batchSaveCustomersToCloud,
  saveSupplierToCloud,
  deleteSupplierFromCloud,
  batchSaveSuppliersToCloud,
  saveExpenseToCloud,
  deleteExpenseFromCloud,
  batchSaveExpensesToCloud,
  saveRestockRecordToCloud,
  saveStoreSecurityToCloud,
  saveStoreMasterPinToCloud,
  fetchStoreMasterPinOnce,
  StoreSecurityConfig,
  saveUserToCloud,
  invalidateSessionWorkerCache,
  deleteUserFromCloud,
  bulkUploadUsersToCloud,
  saveAuditLogToCloud,
  fetchProductsFromCloud,
  fetchStoreProductsCountFromCloud,
  fetchTransactionsFromCloud,
  fetchTodayAndYesterdaySalesFromCloud,
  fetchOlderSalesPageFromCloud,
  backfillAllSalesFromCloud,
  mirrorSalesToSalesCollection,
  getCloudSalesCount,
  hasCompletedSalesBackfill,
  hasCompletedSalesMirror,
  loadSkippedMirrorSales,
  clearSkippedMirrorSales,
  removeSkippedMirrorSale,
  retrySingleSkippedSaleToCloud,
  SkippedMirrorSale,
  SalesBackfillProgress,
  fetchCustomersFromCloud,
  fetchSuppliersFromCloud,
  fetchExpensesFromCloud,
  fetchUsersFromCloud,
  fetchSingleWorkerFromCloud,
  fetchStoreProfile,
  fetchOwnedPrimaryStoreProfile,
  ensureOwnerPrimaryStoreProfile,
  createMerchantStoreProfile,
  migrateLegacyRootCollectionsToOwnerStoreIfNeeded,
  ensureReferralCodeForStore,
  reconcileIncomingReferralRewards,
  normalizeReferralCode,
  saveStoreLanguageToCloud,
  saveStoreCurrencyToCloud,
  saveShopProtectionSettingsToCloud,
  saveShopFeaturesToCloud,
  deleteTransactionFromCloud,
  deleteIsolatedStoreFromCloud,
  clearStoreSubcollectionsFromCloud,
  clearAllTransactionAndLedgerSubcollectionsFromCloud,
  updateStoreProfileDetails,
  isLegacyRofaniStoreBrand,
  upgradeStoreToMultiBranchGroup,
  createBranchStoreInGroup,
  fetchBusinessGroupBranches,
  getCachedGroupBranches,
  saveCachedGroupBranches,
  syncCrossBranchStaffAssignment,
  saveCustomerDepositToCloud,
  saveCustomerComplaintToCloud,
  saveCustomerReturnToCloud,
  canAttemptCloudRead,
  fetchStoreSettingsBundleFromCloud,
  fetchSecondaryCustomerLedgersFromCloud,
  fetchInventoryLedgersFromCloud,
  fetchPurchaseLedgersFromCloud,
  savePurchaseOrderToCloud,
  deletePurchaseOrderFromCloud,
  savePurchaseReturnToCloud,
  deletePurchaseReturnFromCloud,
  fetchCashTransactionsFromCloud,
  saveCashTransactionToCloud,
  deleteCashTransactionFromCloud,
  fetchBankAccountsFromCloud,
  saveBankAccountToCloud,
  deleteBankAccountFromCloud,
  fetchRecycleBinFromCloud,
  saveRecycleBinEntryToCloud,
  deleteRecycleBinEntryFromCloud,
  fetchClosedFinancialYearsFromCloud,
  saveClosedFinancialYearToCloud,
  saveOfferToCloud,
  deleteOfferFromCloud,
  saveStockCountAuditToCloud,
  saveStockAuditLogToCloud,
  saveStockLogToCloud,
  saveBadStockRecordToCloud,
  deleteBadStockRecordFromCloud,
  saveExpenseCategoriesToCloud,
  syncStoreIncrementalDeltaFromCloud,
  runBatchedStoreRepairResync,
  getRepairResyncCooldownInfo,
  RepairResyncProgress,
  RepairResyncResult,
  fetchTransactionsByDateRangeFromCloud,
  fetchExpensesByDateRangeFromCloud,
  invalidateStoreSyncCache,
  hasFetchedThisSession,
  hasLocalCacheMarker,
  markFetchedThisSession,
  markLocalCachePresent,
  computeMaxUpdatedAtIso,
  recordDeltaCursor,
  getDeltaCursor,
  finalizeRemoteConflictSyncState,
  isNonRetryableCloudError,
  StoreSettingsBundle,
  readCachedLocalArray,
  readStoreProfileFromIDB,
  mergeStoreProfilesNonEmpty,
  syncAllWorkersToCloudAccess,
  verifyWorkerEmailAccessInStore,
  verifyWorkerPinDirectlyFromCloud,
  hydrateStoreCatalogForPinSession,
  registerPinStaffSessionInCloud,
  revokePinStaffSessionInCloud,
  cacheTenantArrayLocally,
  tearDownAllCloudListeners,
  subscribeToLiveTodaySales,
  subscribeToLiveStoreSummaryDoc,
  saveCashBalanceSummaryToStoreDoc,
  recordLastCatalogSync,
  getLastCatalogSync,
  isProductsCacheFreshAsync,
  isStoreChannelCacheFresh,
  hydrateSyncMetaFromIDB,
  TWO_HOURS_CACHE_TTL_MS,
  CATALOG_DELTA_CACHE_TTL_MS,
  markCollectionSynced,
  commitQueuedSyncBatchToCloud,
  resolveLocalStorageScopesForCloud,
  getSyncDiagnostics,
} from './lib/cloudSync';
import {
  PendingStaffInvite,
  StaffPinSession,
  parseStaffInviteFromUrl,
  savePendingStaffInvite,
  getPendingStaffInvite,
  clearPendingStaffInvite,
  clearStaffInviteUrlParams,
  saveStaffPinSession,
  getStaffPinSession,
  clearStaffPinSession,
  setStaffInviteLockStoreId,
  getStaffInviteLockStoreId,
  clearStaffInviteLockStoreId,
  sanitizeWorkerAsCashierSessionUser,
  verifyWorkerPinInRoster,
} from './utils/staffInvite';
import { registerNativeBiometricCredential } from './utils/biometricAuth';
import { resolveActiveCheckoutSeller } from './utils/seller';
import { getOrCreateDeviceId } from './utils/deviceId';
import { getLocalDateString, getTransactionLocalDateKey } from './utils/dateHelpers';
import {
  normalizeProductsList,
  normalizeTransactionsList,
  normalizeExpensesList,
  normalizeUsersList,
  normalizeUserRecord,
} from './utils/recordNormalizers';
import { loadMpesaConfig, saveMpesaConfig } from './utils/mpesa';
import {
  saveTransactionSettingsLocal,
  normalizeTransactionSettings,
} from './utils/transactionSettings';
import { buildReconciledProductFixes } from './utils/dataVerification';
import {
  useShopProtectionSettings,
  loadShopProtectionSettings,
  saveShopProtectionSettingsLocal,
  normalizeShopProtectionSettings,
} from './utils/shopProtectionSettings';
import {
  loadItemSettings,
  saveItemSettingsLocal,
  normalizeItemSettings,
} from './utils/itemSettings';
import {
  DEFAULT_SHOP_FEATURES,
  loadShopFeatures,
  normalizeShopFeatures,
  syncShopFeaturesToModuleSettings,
} from './utils/shopFeatures';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  EXPENSE_CATEGORIES_EVENT,
  cleanExpenseCategoryName,
  getExpenseCategoryComparisonKey,
  loadExpenseCategoriesLocal,
  normalizeExpenseCategories,
  saveExpenseCategoriesLocal,
} from './utils/expenseCategories';
import {
  DEFAULT_BUSINESS_TYPE,
  getCombinedBusinessTypeExperience,
  isValidBusinessTypeId,
  mergeStarterCategoriesMulti,
  normalizeBusinessTypesList,
  normalizeCustomBusinessLines,
} from './utils/businessTypes';
import {
  AppLanguageCode,
  DEFAULT_APP_LANGUAGE,
  LanguageProvider,
  STORE_LANGUAGE_EVENT,
  getLanguageConfig,
  loadStoreLanguageLocal,
  normalizeLanguageCode,
  saveStoreLanguageLocal,
  translate,
} from './utils/i18n';
import {
  auth,
  isAuthorizedCloudUser,
  isCloudSessionAuthenticated,
  isOwnerCloudUser,
  isSuperAdminEmail,
  getStoreIdForUser,
  OWNER_PRIMARY_STORE_ID,
  completeGoogleRedirectSignIn,
  signOutFromCloud,
  reloadCurrentAuthUser,
  isGoogleRedirectPending,
  clearGoogleRedirectPending,
  pauseFirestoreNetwork,
  resumeFirestoreNetwork,
  isFirestoreConnectionRecentlyVerified,
  isQuotaExceededError,
  getIsQuotaExceeded,
  getQuotaLockInfo,
  needsQuotaResetProbe,
  verifyAndClearQuotaLock,
  markQuotaExceeded,
  clearQuotaExceeded,
  subscribeToQuotaExceeded,
  FIREBASE_UPGRADE_URL,
  uploadProductImageToStorage,
} from './lib/firebase';
import {
  ACTIVE_SCOPE_STORAGE_KEY,
  VERIFIED_OWNER_CACHE_KEY,
  CLIENT_DEMO_STORE_ID,
  CLIENT_DEMO_MODE_KEY,
  UNAUTHENTICATED_SCOPE_ID,
  CACHED_CLOUD_SESSION_KEY,
  OFFLINE_OWNER_CACHE_AVAILABLE_KEY,
  clearAllCachedAuthFlags,
  clearStaleSignOutAndDemoFlags,
  clearClientDemoStorage,
  setActiveTenantStoreId,
  getActiveTenantStoreId,
  getActiveBranchCloudStoreId,
  setActiveBranchCloudStoreId,
  resolveTenantStorageKey,
  readTenantStorageRaw,
  doesStorageKeyBelongToScope,
  getMappedStoreIdForUid,
  setMappedStoreIdForUid,
  clearLocalDataForStoreScope,
  getLocalMutationRevision,
  isClientDemoScope,
} from './utils/tenantScope';
import {
  createClientDemoProfiles,
  seedClientDemoSandbox,
  buildFreshDemoTransactions,
  buildFreshDemoExpenses,
  buildFreshDemoAttendance,
  buildDemoLocations,
  buildFreshDemoCustomerDeposits,
  buildFreshDemoCustomerComplaints,
  buildFreshDemoCustomerReturns,
} from './utils/demoPreset';
import {
  safeGetJSON,
  safeSetJSON,
  safeRemove,
  checkAndRunRollingSalesArchive,
  offloadHeavyLocalStorageToIDB,
  getLocalStorageUsageStats,
  getPendingIDBMigrationValue,
} from './utils/safeStorage';
import {
  getAllProductImagesFromIndexedDB,
  saveProductImageToIndexedDB,
  saveAllProductImagesToIndexedDB,
  deleteProductImageFromIndexedDB,
} from './utils/imageStorage';
import {
  compressImageDataUrlForCloud,
  MAX_CLOUD_PRODUCT_IMAGE_CHARS,
  isTemporaryBlobUrl,
  isValidPersistentImageUrl,
} from './utils/imageOptimizer';
import { OfflineSyncBanner } from './components/Network/OfflineSyncBanner';
import { NetworkStatusBadge } from './components/Network/NetworkStatusBadge';
import {
  getIsOnline,
  addPendingSyncItem,
  addPendingSyncItemsBatch,
  clearPendingSyncItemsBatch,
  getPendingSyncQueue,
  getPendingSyncCount,
  removePendingSyncItem,
  addSyncHistoryEntry,
  recordAutoSyncFailure,
  resetSyncBackoffState,
  getSyncBackoffState,
  useNetworkStatus,
  MANUAL_RETRY_COOLDOWN_MS,
  MANUAL_SYNC_ONLY,
  SINGLE_ITEM_AUTO_SYNC_DEBOUNCE_MS,
  QUEUE_ITEM_ENQUEUED_EVENT,
  hasSyncItemFailed,
  markSyncItemsFailed,
  clearSyncItemFailures,
  clearAllSyncItemFailures,
  removePendingSyncItemsBatch,
  PendingSyncItem,
  SyncRetryResult,
} from './utils/offlineSync';
import {
  SyncConflictRecordType,
  SyncConflict,
  ConflictResolutionChoice,
  mergeRecordsWithConflictDetection,
  mergeLocalSnapshotsPreferringNewest,
} from './utils/syncConflicts';
import { findRecoverableBackups, protectLargestBackup, getBackupDataByKey } from './utils/backupRecovery';
import {
  buildCompleteStoreBackupPayload,
  getStoreBackupFileName,
  recordLastBackupMeta,
  triggerBrowserDownload,
} from './utils/storeBackup';
import { isSoundEnabled, setSoundEnabled, subscribeToSoundPref, playButtonSound, playLowStockAlertSound } from './utils/uiFeedback';
import { saveToIDB, getFromIDB, removeFromIDB } from './utils/idbStorage';
import {
  deduplicateProducts,
  findDuplicateProduct,
  findDuplicateCustomer,
  findDuplicateSupplier,
  findDuplicateWorker,
  normalizeCodeForMatch,
  normalizeMatchText,
} from './utils/deduplicate';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  getActiveStockAlertsSummary,
  pruneDismissedAlertIds,
  readStoredDismissedAlertIds,
  STOCK_ALERTS_UPDATED_EVENT,
  writeStoredDismissedAlertIds,
} from './utils/stockAlerts';

function haveProductListsChanged(a: Product[], b: Product[]): boolean {
  if (a === b) return false;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    const p1 = a[i];
    const p2 = b[i];
    if (
      !p1 ||
      !p2 ||
      p1.id !== p2.id ||
      p1.updatedAt !== p2.updatedAt ||
      p1.stockQuantity !== p2.stockQuantity ||
      p1.sellingPrice !== p2.sellingPrice ||
      p1.costPrice !== p2.costPrice ||
      p1.name !== p2.name ||
      p1.category !== p2.category ||
      p1.barcode !== p2.barcode ||
      p1.sku !== p2.sku ||
      (p1.imageUrl || '') !== (p2.imageUrl || '')
    ) {
      return true;
    }
  }
  return false;
}

function haveTransactionListsChanged(a: Transaction[], b: Transaction[]): boolean {
  if (a === b) return false;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    const t1 = a[i];
    const t2 = b[i];
    if (
      !t1 ||
      !t2 ||
      t1.id !== t2.id ||
      t1.updatedAt !== t2.updatedAt ||
      t1.editedAt !== t2.editedAt ||
      t1.grandTotal !== t2.grandTotal ||
      t1.paymentStatus !== t2.paymentStatus
    ) {
      return true;
    }
  }
  return false;
}

function haveUserListsChanged(a: User[], b: User[]): boolean {
  if (a === b) return false;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    const u1 = a[i];
    const u2 = b[i];
    if (
      !u1 ||
      !u2 ||
      u1.id !== u2.id ||
      u1.updatedAt !== u2.updatedAt ||
      u1.name !== u2.name ||
      u1.role !== u2.role ||
      u1.pin !== u2.pin ||
      u1.status !== u2.status ||
      JSON.stringify(u1.roles || []) !== JSON.stringify(u2.roles || []) ||
      JSON.stringify(u1.assignedRoles || []) !== JSON.stringify(u2.assignedRoles || []) ||
      JSON.stringify(u1.permissions || {}) !== JSON.stringify(u2.permissions || {}) ||
      JSON.stringify(u1.financialPermissions || {}) !== JSON.stringify(u2.financialPermissions || {})
    ) {
      return true;
    }
  }
  return false;
}

function haveIdTimestampListsChanged<T extends { id: string; updatedAt?: string }>(a: T[], b: T[]): boolean {
  if (a === b) return false;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return true;
  const mapA = new Map<string, T>();
  for (const item of a) {
    if (item?.id) mapA.set(item.id, item);
  }
  if (mapA.size !== b.length) return true;
  for (const itemB of b) {
    const itemA = itemB?.id ? mapA.get(itemB.id) : undefined;
    if (!itemA || itemA.updatedAt !== itemB.updatedAt) {
      return true;
    }
    if (JSON.stringify(itemA) !== JSON.stringify(itemB)) {
      return true;
    }
  }
  return false;
}

const RESOLVED_CONFLICT_FPS_STORAGE_KEY = 'rofani_pos_resolved_conflict_fps';

const DELETED_PRODUCTS_STORAGE_KEY = 'retail_pos_deleted_products';
const DEMO_FINANCIAL_SCRUB_FLAG_KEY = 'rofani_pos_demo_financials_scrubbed_v1';

const HARDCODED_DEMO_IDS = {
  transactions: new Set(['tx-101', 'tx-102', 'tx-103', 'tx-104', 'tx-105']),
  expenses: new Set(['exp-1', 'exp-2', 'exp-3', 'exp-4', 'exp-5']),
  cashTransactions: new Set([
    'ct-101', 'ct-102', 'ct-103', 'ct-104', 'ct-105',
    'ct-106', 'ct-107', 'ct-108', 'ct-109', 'ct-110',
  ]),
  financingFacilities: new Set(['fac-101', 'fac-102', 'fac-103', 'fac-104']),
  workerLoans: new Set(['wln-1001', 'wln-1002']),
  commissionPayouts: new Set(['payout-101']),
  purchaseOrders: new Set(['po-101', 'po-102']),
  restockRecords: new Set(['rst-001', 'rst-002', 'rst-003', 'rst-004', 'rst-005', 'rst-006']),
  attendance: new Set(['att-1', 'att-2', 'att-3', 'att-4', 'att-5', 'att-6']),
  onlineOrders: new Set(['ord-901', 'ord-902']),
  stockTransfers: new Set(['trf-101', 'trf-102']),
  scanLogs: new Set([
    'scan-log-1', 'scan-log-2', 'scan-log-3', 'scan-log-4',
    'scan-log-5', 'scan-log-6', 'scan-log-7',
  ]),
  auditLogs: new Set(['audit-init-001', 'audit-init-002', 'audit-init-003', 'audit-init-004']),
};

function scrubSeededDemoFinancialsForLiveScope(scope?: string | null): void {
  const sid = (scope || getActiveTenantStoreId() || '').trim();
  if (!sid || sid === UNAUTHENTICATED_SCOPE_ID || isClientDemoScope(sid)) return;
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    const flagKey = resolveTenantStorageKey(DEMO_FINANCIAL_SCRUB_FLAG_KEY, sid);
    if (window.localStorage.getItem(flagKey) === '1') return;

    const stripByIdSet = (baseKey: string, idSet: Set<string>) => {
      const resolvedKey = resolveTenantStorageKey(baseKey, sid);
      const raw = readTenantStorageRaw(baseKey, sid);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const filtered = parsed.filter((item: any) => !item?.id || !idSet.has(String(item.id)));
        if (filtered.length !== parsed.length) {
          saveToIDB(resolvedKey, filtered).catch(() => {});
          try {
            window.localStorage.removeItem(resolvedKey);
          } catch {}
        }
      } catch {}
    };

    stripByIdSet('retail_pos_transactions', HARDCODED_DEMO_IDS.transactions);
    stripByIdSet('pos_store_sales', HARDCODED_DEMO_IDS.transactions);
    stripByIdSet('retail_pos_expenses', HARDCODED_DEMO_IDS.expenses);
    stripByIdSet('retail_pos_cash_transactions', HARDCODED_DEMO_IDS.cashTransactions);
    stripByIdSet('retail_pos_financing_facilities', HARDCODED_DEMO_IDS.financingFacilities);
    stripByIdSet('retail_pos_worker_loans', HARDCODED_DEMO_IDS.workerLoans);
    stripByIdSet('retail_pos_commission_payouts', HARDCODED_DEMO_IDS.commissionPayouts);
    stripByIdSet('retail_pos_purchase_orders', HARDCODED_DEMO_IDS.purchaseOrders);
    stripByIdSet('retail_pos_restock_records', HARDCODED_DEMO_IDS.restockRecords);
    stripByIdSet('retail_pos_attendance', HARDCODED_DEMO_IDS.attendance);
    stripByIdSet('retail_pos_online_orders', HARDCODED_DEMO_IDS.onlineOrders);
    stripByIdSet('retail_pos_stock_transfers', HARDCODED_DEMO_IDS.stockTransfers);
    stripByIdSet('retail_pos_barcode_scan_logs', HARDCODED_DEMO_IDS.scanLogs);
    stripByIdSet('retail_pos_sensitive_action_logs', HARDCODED_DEMO_IDS.auditLogs);

    window.localStorage.setItem(flagKey, '1');
  } catch {}
}

function getDeletedProductIds(): Set<string> {
  const ids = safeGetJSON<string[]>(DELETED_PRODUCTS_STORAGE_KEY, []);
  return new Set(Array.isArray(ids) ? ids.filter(Boolean) : []);
}

function markProductDeletedLocally(productId: string): void {
  if (!productId) return;
  const ids = getDeletedProductIds();
  ids.add(productId);
  safeSetJSON(DELETED_PRODUCTS_STORAGE_KEY, Array.from(ids).slice(-2500));
}

function markProductsDeletedLocally(productIds: string[]): void {
  if (!productIds || productIds.length === 0) return;
  const ids = getDeletedProductIds();
  productIds.forEach((pid) => {
    if (pid) ids.add(pid);
  });
  safeSetJSON(DELETED_PRODUCTS_STORAGE_KEY, Array.from(ids).slice(-2500));
}

function unmarkProductDeletedLocally(productId: string): void {
  if (!productId) return;
  const ids = getDeletedProductIds();
  if (ids.delete(productId)) {
    safeSetJSON(DELETED_PRODUCTS_STORAGE_KEY, Array.from(ids));
  }
}

function parseProductTimestampMs(val?: string): number {
  if (!val || typeof val !== 'string') return 0;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

function getPendingRecordMap<T extends { id: string }>(
  queueType:
    | 'product'
    | 'sale'
    | 'customer'
    | 'supplier'
    | 'expense'
    | 'user'
    | 'cash_transaction'
    | 'bank_account'
): Map<string, T> {
  const map = new Map<string, T>();
  try {
    const queue = getPendingSyncQueue();
    queue.forEach((item) => {
      if (item.type === queueType && item.data && item.data.id && !item.data._deleted) {
        const rec = item.data as T & { updatedAt?: string; editedAt?: string };
        const existing = map.get(rec.id) as (T & { updatedAt?: string; editedAt?: string }) | undefined;
        const recTs = parseProductTimestampMs(rec.editedAt || rec.updatedAt);
        const existingTs = existing ? parseProductTimestampMs(existing.editedAt || existing.updatedAt) : -1;
        if (!existing || recTs >= existingTs) {
          map.set(rec.id, rec);
        }
      }
    });
  } catch {}
  return map;
}

function getPendingProductMap(): Map<string, Product> {
  return getPendingRecordMap<Product>('product');
}

function clearPendingSyncItemsForRecord(recordType: SyncConflictRecordType, recordId: string): void {
  try {
    const queueType = recordType === 'transaction' ? 'sale' : recordType;
    const queue = getPendingSyncQueue();
    queue.forEach((item) => {
      if (item.type === queueType && String(item.data?.id || '') === String(recordId)) {
        removePendingSyncItem(item.id);
      }
    });
  } catch {}
}

function mergeProductListsByTimestamp(
  localProducts: Product[],
  incomingProducts: Product[],
  deletedIds: Set<string> = getDeletedProductIds(),
  pendingMap: Map<string, Product> = getPendingProductMap()
): Product[] {
  const prodMap = new Map<string, Product>();

  (localProducts || []).forEach((lp) => {
    if (lp && lp.id && !deletedIds.has(lp.id)) {
      prodMap.set(lp.id, lp);
    }
  });

  // Ensure any locally queued unsynced product edits/additions are never lost
  pendingMap.forEach((pendingProd, id) => {
    if (deletedIds.has(id)) return;
    const existing = prodMap.get(id);
    if (!existing || parseProductTimestampMs(pendingProd.updatedAt) >= parseProductTimestampMs(existing.updatedAt)) {
      const pendingImg = isValidPersistentImageUrl(pendingProd.imageUrl) ? pendingProd.imageUrl : '';
      const existingImg = isValidPersistentImageUrl(existing?.imageUrl) ? existing!.imageUrl : '';
      prodMap.set(id, {
        ...pendingProd,
        imageUrl: pendingImg || existingImg || '',
      });
    }
  });

  (incomingProducts || []).forEach((remoteItem) => {
    if (!remoteItem || !remoteItem.id || deletedIds.has(remoteItem.id)) return;
    const remoteImg = isValidPersistentImageUrl(remoteItem.imageUrl) ? remoteItem.imageUrl : '';
    const sanitizedRemote = isTemporaryBlobUrl(remoteItem.imageUrl)
      ? { ...remoteItem, imageUrl: '' }
      : remoteItem;
    const local = prodMap.get(remoteItem.id);
    if (!local) {
      prodMap.set(remoteItem.id, sanitizedRemote);
      return;
    }

    const localImg = isValidPersistentImageUrl(local.imageUrl) ? local.imageUrl : '';
    const remoteMs = parseProductTimestampMs(remoteItem.updatedAt);
    const localMs = parseProductTimestampMs(local.updatedAt);
    const hasPendingLocalWrite = pendingMap.has(remoteItem.id);

    // Strictly newer (`>`) wins, and never clobber an unsynced local pending edit or strip a valid imageUrl
    if (remoteMs > localMs && (!hasPendingLocalWrite || remoteMs > parseProductTimestampMs(pendingMap.get(remoteItem.id)?.updatedAt))) {
      prodMap.set(remoteItem.id, {
        ...sanitizedRemote,
        imageUrl: remoteImg || localImg || '',
      });
    } else if (!localImg && remoteImg) {
      prodMap.set(remoteItem.id, {
        ...local,
        imageUrl: remoteImg,
      });
    } else if (isTemporaryBlobUrl(local.imageUrl)) {
      prodMap.set(remoteItem.id, {
        ...local,
        imageUrl: remoteImg || '',
      });
    }
  });

  return Array.from(prodMap.values());
}

export default function App() {
  // Navigation & Display Layout State
  const VALID_TABS = [
    'pos',
    'inventory',
    'purchasing',
    'stocktake',
    'contacts',
    'cashmanagement',
    'cashinhand',
    'bankaccounts',
    'expenses',
    'attendance',
    'reports',
    'mysales',
    'onlinestore',
    'onlineorders',
    'settings',
    'auditlogs',
    'menu',
    'about',
  ] as const;

  type AppTab = (typeof VALID_TABS)[number];

  const getAllowedWorkerHomeTab = useCallback((user?: User | null): AppTab => {
    if (
      user &&
      (hasRole(user, 'Inventory Staff') ||
        hasRole(user, 'Stock Ins Role') ||
        hasRole(user, 'Stock Setup Role')) &&
      hasTabPermission(user, 'inventory')
    ) {
      return 'inventory';
    }
    return 'pos';
  }, []);

  const isShopOwnerRef = useRef<boolean>(false);
  const pushActivityAlertRef = useRef<
    ((
      severity: 'info' | 'warning' | 'danger',
      title: string,
      message: string,
      options?: { actionLabel?: string; onAction?: () => void }
    ) => void) | null
  >(null);
  const openOwnerPinUnlockRef = useRef<((targetTab?: AppTab, mode?: 'temp_peek' | 'switch_owner') => void) | null>(null);

  const notifyOwnerAccessRequired = useCallback((requestedTab?: AppTab) => {
    pushActivityAlertRef.current?.(
      'warning',
      'Owner/Admin Access Required',
      'Enter the Store Owner PIN to temporarily view this restricted screen without switching the active worker account.',
      {
        actionLabel: 'Enter Owner PIN',
        onAction: () => openOwnerPinUnlockRef.current?.(requestedTab, 'temp_peek'),
      }
    );
  }, []);

  const [activeTab, setRawActiveTab] = useState<AppTab>(() => {
    const savedTab = safeGetJSON<AppTab>('retail_pos_active_tab', 'pos', (val) => VALID_TABS.includes(val));
    if (isOwnerOnlyFinancialTab(savedTab)) {
      const hasStaffInit = Boolean(
        getStaffPinSession() || getStaffInviteLockStoreId() || parseStaffInviteFromUrl()
      );
      const savedRawUser = safeGetJSON<User | null>('retail_pos_active_user', null);
      const initIsOwner =
        !hasStaffInit && (!savedRawUser || isShopOwnerRole(savedRawUser));
      if (!initIsOwner && !canUserAccessTab(savedRawUser, savedTab, false)) {
        if (
          savedRawUser &&
          (hasRole(savedRawUser, 'Inventory Staff') ||
            hasRole(savedRawUser, 'Stock Ins Role') ||
            hasRole(savedRawUser, 'Stock Setup Role')) &&
          hasTabPermission(savedRawUser, 'inventory')
        ) {
          return 'inventory';
        }
        return 'pos';
      }
    }
    return savedTab;
  });
  const [mySalesReceiptTx, setMySalesReceiptTx] = useState<Transaction | null>(null);
  const [workspaceRecoveryNonce, setWorkspaceRecoveryNonce] = useState(0);
  const workspaceErrorActiveRef = useRef(false);
  const resetTransientSubViewsAndModalsRef = useRef<((options?: { goHome?: boolean }) => void) | null>(null);
  const [viewHistory, setViewHistory] = useState<AppTab[]>([]);
  const activeTabRef = useRef<AppTab>(activeTab);
  const viewHistoryRef = useRef<AppTab[]>(viewHistory);

  useEffect(() => {
    activeTabRef.current = activeTab;
    safeSetJSON('retail_pos_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    viewHistoryRef.current = viewHistory;
  }, [viewHistory]);

  const setActiveTab = useCallback(
    (nextOrUpdater: AppTab | ((prev: AppTab) => AppTab)) => {
      const prevTab = activeTabRef.current;
      const requestedTab = typeof nextOrUpdater === 'function' ? nextOrUpdater(prevTab) : nextOrUpdater;
      if (!VALID_TABS.includes(requestedTab)) return;
      let nextTab = requestedTab;
      if (!canUserAccessTab(currentUserRef.current, requestedTab, isShopOwnerRef.current) && isOwnerOnlyFinancialTab(requestedTab)) {
        setReportsNavIntent(null);
        setCashbookNavIntent(null);
        notifyOwnerAccessRequired(requestedTab);
        nextTab = getAllowedWorkerHomeTab(currentUserRef.current);
      }
      if (workspaceErrorActiveRef.current) {
        resetTransientSubViewsAndModalsRef.current?.();
      }
      if (nextTab !== prevTab) {
        if (isOwnerOnlyFinancialTab(prevTab)) {
          setTemporarilyUnlockedTabs((prev) => {
            if (!prev.has(prevTab as TabKey)) return prev;
            const next = new Set(prev);
            next.delete(prevTab as TabKey);
            return next;
          });
        }
        setViewHistory((prev) => {
          const nextHistory = prev[prev.length - 1] === prevTab ? prev : [...prev, prevTab];
          return nextHistory.slice(-20);
        });
        activeTabRef.current = nextTab;
        setRawActiveTab(nextTab);
      }
    },
    [getAllowedWorkerHomeTab, notifyOwnerAccessRequired]
  );

  const navigateBack = useCallback(() => {
    if (workspaceErrorActiveRef.current) {
      resetTransientSubViewsAndModalsRef.current?.();
    }
    const history = viewHistoryRef.current;
    if (history.length > 0) {
      let idx = history.length - 1;
      while (
        idx >= 0 &&
        isOwnerOnlyFinancialTab(history[idx]) &&
        !canUserAccessTab(currentUserRef.current, history[idx], isShopOwnerRef.current)
      ) {
        idx -= 1;
      }
      if (idx >= 0) {
        const targetTab = history[idx];
        const departingTab = activeTabRef.current;
        if (departingTab !== targetTab && isOwnerOnlyFinancialTab(departingTab)) {
          setTemporarilyUnlockedTabs((prev) => {
            if (!prev.has(departingTab as TabKey)) return prev;
            const next = new Set(prev);
            next.delete(departingTab as TabKey);
            return next;
          });
        }
        const nextHistory = history.slice(0, idx);
        viewHistoryRef.current = nextHistory;
        setViewHistory(nextHistory);
        activeTabRef.current = targetTab;
        setRawActiveTab(targetTab);
        return;
      }
      viewHistoryRef.current = [];
      setViewHistory([]);
    }
    const fallbackHome = isShopOwnerRef.current ? 'pos' : getAllowedWorkerHomeTab(currentUserRef.current);
    const departingTab = activeTabRef.current;
    if (departingTab !== fallbackHome) {
      if (isOwnerOnlyFinancialTab(departingTab)) {
        setTemporarilyUnlockedTabs((prev) => {
          if (!prev.has(departingTab as TabKey)) return prev;
          const next = new Set(prev);
          next.delete(departingTab as TabKey);
          return next;
        });
      }
      activeTabRef.current = fallbackHome;
      setRawActiveTab(fallbackHome);
    }
  }, [getAllowedWorkerHomeTab]);

  const handleAiQuickNavigate = useCallback(
    (actionId: AiQuickActionId) => {
      const nonce = Date.now();
      if (
        !isShopOwnerRef.current &&
        (actionId === 'open_todays_sales' ||
          actionId === 'open_sales_history' ||
          actionId === 'open_cash_in_hand' ||
          actionId === 'open_settings')
      ) {
        notifyOwnerAccessRequired();
        setActiveTab(getAllowedWorkerHomeTab(currentUserRef.current));
        return;
      }
      if (actionId === 'open_todays_sales') {
        setReportsNavIntent({ nonce, reportId: 'sale_report', datePreset: 'today' });
        setActiveTab('reports');
      } else if (actionId === 'open_sales_history') {
        setReportsNavIntent({ nonce, reportId: 'all_transactions' });
        setActiveTab('reports');
      } else if (actionId === 'open_pos') {
        setActiveTab('pos');
      } else if (actionId === 'open_inventory') {
        setActiveTab('inventory');
      } else if (actionId === 'open_restock') {
        setPurchasingNavIntent({ nonce, subTab: 'purchase_bills', statusFilter: 'all', showPayablesDueOnly: false });
        setActiveTab('purchasing');
      } else if (actionId === 'open_cloud_sync') {
        setShowCloudSyncModal(true);
      } else if (actionId === 'open_settings') {
        setActiveTab('settings');
      } else if (actionId === 'open_cash_in_hand') {
        setActiveTab('cashinhand');
      } else if (actionId === 'open_contacts') {
        setContactsNavIntent({ nonce, tab: 'customers', subView: 'directory', customerFilter: 'debt' });
        setActiveTab('contacts');
      }
    },
    [setActiveTab, getAllowedWorkerHomeTab, notifyOwnerAccessRequired]
  );

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_sidebar_collapsed', false, (val) => typeof val === 'boolean')
  );

  useEffect(() => {
    safeSetJSON('retail_pos_sidebar_collapsed', isSidebarCollapsed);
  }, [isSidebarCollapsed]);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [displayTheme, setDisplayTheme] = useState<'light' | 'dark' | 'contrast'>(() =>
    safeGetJSON<'light' | 'dark' | 'contrast'>('retail_pos_display_theme', 'light', (val) =>
      ['light', 'dark', 'contrast'].includes(val)
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_display_theme', displayTheme);
  }, [displayTheme]);

  const [fontScale, setFontScale] = useState<'normal' | 'large'>(() =>
    safeGetJSON<'normal' | 'large'>('retail_pos_font_scale', 'normal', (val) =>
      ['normal', 'large'].includes(val)
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_font_scale', fontScale);
  }, [fontScale]);

  // Format Switcher State (Computer / Desktop vs Mobile Phone Frame)
  const [deviceFormat, setDeviceFormat] = useState<'computer' | 'phone'>(() => {
    const saved = safeGetJSON('retail_pos_device_format', null, (val) => val === 'computer' || val === 'phone');
    if (saved === 'computer' || saved === 'phone') return saved;
    // Auto-detect mobile phone screens on first visit
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return 'phone';
    }
    return 'computer';
  });

  useEffect(() => {
    safeSetJSON('retail_pos_device_format', deviceFormat);
  }, [deviceFormat]);

  const [phoneOrientation, setPhoneOrientation] = useState<'portrait' | 'landscape'>(() =>
    safeGetJSON<'portrait' | 'landscape'>('retail_pos_phone_orientation', 'portrait', (val) =>
      ['portrait', 'landscape'].includes(val)
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_phone_orientation', phoneOrientation);
  }, [phoneOrientation]);

  const [phoneModel, setPhoneModel] = useState<'iphone15pro' | 'galaxyS24' | 'pixel8'>(() =>
    safeGetJSON<'iphone15pro' | 'galaxyS24' | 'pixel8'>('retail_pos_phone_model', 'iphone15pro', (val) =>
      ['iphone15pro', 'galaxyS24', 'pixel8'].includes(val)
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_phone_model', phoneModel);
  }, [phoneModel]);

  // Stock alert filter toggle state
  const [inventoryLowStockOnly, setInventoryLowStockOnly] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_low_stock_only', false, (val) => typeof val === 'boolean')
  );

  useEffect(() => {
    safeSetJSON('retail_pos_low_stock_only', inventoryLowStockOnly);
  }, [inventoryLowStockOnly]);

  // Cross-view KPI card drill-down navigation intents
  const [reportsNavIntent, setReportsNavIntent] = useState<{
    nonce: number;
    reportId?: string;
    datePreset?: 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom';
    metricDetail?: 'revenue' | 'profit' | 'discounts' | 'netprofit';
  } | null>(null);
  const [salesBackfillProgress, setSalesBackfillProgress] = useState<SalesBackfillProgress | null>(null);
  const [skippedMirrorSales, setSkippedMirrorSales] = useState<SkippedMirrorSale[]>([]);
  const [showSkippedSalesModal, setShowSkippedSalesModal] = useState(false);
  const [retryingSkippedSaleId, setRetryingSkippedSaleId] = useState<string | null>(null);
  const [skippedSalesFeedback, setSkippedSalesFeedback] = useState<string | null>(null);
  const salesBackfillAttemptedRef = useRef<string>('');
  const [inventoryNavIntent, setInventoryNavIntent] = useState<{
    nonce: number;
    filter: 'all' | 'low_stock' | 'out_of_stock' | 'dead_stock' | 'stock_value' | 'profit_estimate';
    openImport?: boolean;
  } | null>(null);
  const [purchasingNavIntent, setPurchasingNavIntent] = useState<{
    nonce: number;
    subTab?: 'pos_list' | 'purchase_bills' | 'payment_out' | 'purchase_returns' | 'suppliers';
    statusFilter?: 'all' | 'Pending' | 'Received' | 'Cancelled';
    showPayablesDueOnly?: boolean;
  } | null>(null);
  const [cashbookNavIntent, setCashbookNavIntent] = useState<{
    nonce: number;
    tab?: 'ledger' | 'loans' | 'payables' | 'denominations' | 'balancesheet';
    typeFilter?: 'ALL' | 'CASH_IN' | 'CASH_OUT';
    paymentMethodFilter?: 'ALL' | 'cash' | 'mpesa' | 'bank_transfer' | 'cheque';
  } | null>(null);
  const [contactsNavIntent, setContactsNavIntent] = useState<{
    nonce: number;
    tab?: 'customers' | 'suppliers' | 'whatsapp';
    subView?: 'directory' | 'sales_partial' | 'deposits' | 'returns' | 'complaints' | 'reminders';
    customerFilter?: 'all' | 'debt' | 'clear';
    supplierFilter?: 'all' | 'payable' | 'clear';
    openCustomerId?: string;
    openCustomerName?: string;
    resetModals?: boolean;
  } | null>(null);

  const handleOpenCustomerProfile = (customerId?: string, customerName?: string) => {
    setContactsNavIntent({
      nonce: Date.now(),
      tab: 'customers',
      subView: 'directory',
      customerFilter: 'all',
      openCustomerId: customerId,
      openCustomerName: customerName,
    });
    setActiveTab('contacts');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
      setIsFullscreen(false);
    }
  };

  const openInNewTab = () => {
    window.open(window.location.href, '_blank');
  };

  // Role, Worker Users & PIN Security State with safe lazy initialization & strict no-seed overwrite protection
  const [allUsers, setAllUsersState] = useState<User[]>(() => {
    try {
      const activeScope = getActiveTenantStoreId();
      const isDemoScope =
        activeScope === CLIENT_DEMO_STORE_ID ||
        activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
      const fallbackUsers = isDemoScope ? INITIAL_USERS : [];
      const primary = readTenantStorageRaw('retail_pos_users');
      const secondary = readTenantStorageRaw('pos_store_staff_users');
      const saved = primary || secondary;
      const rawUsers = saved ? JSON.parse(saved) : fallbackUsers;
      const migrated = normalizeUsersList(Array.isArray(rawUsers) ? rawUsers : fallbackUsers);

      const hasAdmin = migrated.some((u: any) => hasRole(u, 'Admin'));
      if (!hasAdmin && migrated.length > 0) {
        const adminCandidateIdx = migrated.findIndex((u: any) => u.id === 'usr-1');
        const targetIdx = adminCandidateIdx >= 0 ? adminCandidateIdx : 0;
        migrated[targetIdx] = {
          ...migrated[targetIdx],
          role: 'Admin',
          roles: Array.from(new Set([...(migrated[targetIdx].roles || []), 'Admin' as Role])),
          pin: migrated[targetIdx].pin || (isDemoScope ? '1234' : ''),
          permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
        };
      }
      return migrated;
    } catch {
      const activeScope = getActiveTenantStoreId();
      const isDemoScope =
        activeScope === CLIENT_DEMO_STORE_ID ||
        activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
      return isDemoScope ? INITIAL_USERS : [];
    }
  });

  const setAllUsers = (newVal: User[] | ((prev: User[]) => User[])) => {
    setAllUsersState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      allUsersRef.current = next;
      safeSetJSON('retail_pos_users', next);
      safeSetJSON('pos_store_staff_users', next);
      return next;
    });
  };

  const [currentUser, setCurrentUser] = useState<User>(() => {
    const activeScope = getActiveTenantStoreId();
    const isDemoScope =
      activeScope === CLIENT_DEMO_STORE_ID ||
      activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const hasStaffSessionInit = Boolean(
      getStaffPinSession() || getStaffInviteLockStoreId() || parseStaffInviteFromUrl()
    );
    const fallbackGuestUser: User = {
      id: 'usr-guest',
      name: 'Store Account',
      role: hasStaffSessionInit ? 'Cashier' : 'Admin',
      roles: [hasStaffSessionInit ? 'Cashier' : 'Admin'],
      email: '',
      pin: '',
      status: 'active',
    };
    const rawCurrent = safeGetJSON<User>(
      'retail_pos_active_user',
      isDemoScope ? INITIAL_USERS[0] : fallbackGuestUser
    );
    const normalized = normalizeUserRecord(rawCurrent) || fallbackGuestUser;
    return hasStaffSessionInit
      ? sanitizeWorkerAsCashierSessionUser(normalized)
      : normalized;
  });
  const currentUserRef = useRef<User>(currentUser);
  currentUserRef.current = currentUser;

  // Security Configuration (PIN / Password / Biometric Protection)
  const [requirePinOnStartup, setRequirePinOnStartup] = useState<boolean>(() =>
    safeGetJSON('retail_pos_require_pin_startup', true)
  );
  const [biometricUnlockEnabled, setBiometricUnlockEnabled] = useState<boolean>(() =>
    safeGetJSON('retail_pos_biometric_unlock', false, (v) => typeof v === 'boolean')
  );
  const [masterPin, setMasterPin] = useState<string>(() => {
    const activeScope = getActiveTenantStoreId();
    const isDemoScope =
      activeScope === CLIENT_DEMO_STORE_ID ||
      activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const cachedProf = safeGetJSON<StoreSubscriptionProfile | null>('rofani_pos_store_profile', null);
    const profPin = cachedProf?.id === activeScope ? (cachedProf?.masterPin || '').trim() : '';
    const storedPin = safeGetJSON<string>('retail_pos_master_pin', '').trim();
    return profPin || storedPin || (isDemoScope ? '1234' : '');
  });
  const [ownerRecoveryEmail, setOwnerRecoveryEmail] = useState<string>(() =>
    safeGetJSON(
      'retail_pos_recovery_email',
      getActiveTenantStoreId() === OWNER_PRIMARY_STORE_ID ? 'NivaJuma@gmail.com' : ''
    )
  );
  const [emergencyRecoveryKey, setEmergencyRecoveryKey] = useState<string>(() =>
    safeGetJSON('retail_pos_emergency_key', 'ROFANI-RESET-2026')
  );

  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  // Restore terminal locked state or default to requirePinOnStartup
  const [isTerminalLocked, setIsTerminalLocked] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_terminal_locked', safeGetJSON('retail_pos_require_pin_startup', true), (val) => typeof val === 'boolean')
  );

  useEffect(() => {
    safeSetJSON('retail_pos_terminal_locked', isTerminalLocked);
  }, [isTerminalLocked]);

  const [showShopQrModal, setShowShopQrModal] = useState(false);
  const [showBusinessCardModal, setShowBusinessCardModal] = useState(false);
  const [show9PmSummaryModal, setShow9PmSummaryModal] = useState(false);
  const [activityAlertBanner, setActivityAlertBanner] = useState<{
    id: string;
    severity: 'info' | 'warning' | 'danger';
    title: string;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [showOwnerPinUnlockModal, setShowOwnerPinUnlockModal] = useState(false);
  const [pendingOwnerUnlockTab, setPendingOwnerUnlockTab] = useState<AppTab | null>(null);
  const [ownerPinUnlockMode, setOwnerPinUnlockMode] = useState<'temp_peek' | 'switch_owner'>('temp_peek');
  const [manualWorkerSessionActive, setManualWorkerSessionActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem('retail_pos_manual_worker_session') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      if (manualWorkerSessionActive) {
        localStorage.setItem('retail_pos_manual_worker_session', '1');
      } else {
        localStorage.removeItem('retail_pos_manual_worker_session');
      }
    } catch {}
  }, [manualWorkerSessionActive]);

  // Target user when switching workers via PIN lock modal
  const [pinModalTargetUser, setPinModalTargetUser] = useState<User | null>(null);
  // Set of tabs temporarily authorized by explicit Owner/Supervisor PIN during this in-memory session only
  const [temporarilyUnlockedTabs, setTemporarilyUnlockedTabs] = useState<Set<TabKey>>(() => new Set());
  const temporarilyUnlockedTabsRef = useRef<Set<TabKey>>(temporarilyUnlockedTabs);
  temporarilyUnlockedTabsRef.current = temporarilyUnlockedTabs;

  useEffect(() => {
    try {
      localStorage.removeItem('retail_pos_unlocked_tabs');
    } catch {}
  }, []);

  const [showStaffModal, setShowStaffModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_staff_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_staff_modal', showStaffModal);
  }, [showStaffModal]);

  const [showInstallModal, setShowInstallModal] = useState(false);

  const [showCloudSyncModal, setShowCloudSyncModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_cloud_sync_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_cloud_sync_modal', showCloudSyncModal);
  }, [showCloudSyncModal]);

  const [showPrintBarcodesModal, setShowPrintBarcodesModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_print_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_print_modal', showPrintBarcodesModal);
  }, [showPrintBarcodesModal]);

  const [cachedCloudSession, setCachedCloudSession] = useState<{
    uid: string;
    email?: string | null;
    isOwner?: boolean;
  } | null>(() => safeGetJSON(CACHED_CLOUD_SESSION_KEY, null));
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [isFirebaseAuthReady, setIsFirebaseAuthReady] = useState<boolean>(() => Boolean(auth.currentUser));
  const [hasAuthSettledFromFirebase, setHasAuthSettledFromFirebase] = useState<boolean>(() => Boolean(auth.currentUser));
  const [isRedirectResultLoading, setIsRedirectResultLoading] = useState<boolean>(() => isGoogleRedirectPending());
  const [allowOfflineOwnerMode, setAllowOfflineOwnerMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const allowOfflineOwnerModeRef = useRef<boolean>(allowOfflineOwnerMode);
  allowOfflineOwnerModeRef.current = allowOfflineOwnerMode;
  const [resolvedProfileCheckUid, setResolvedProfileCheckUid] = useState<string | null>(null);
  const [pendingStaffInvite, setPendingStaffInvite] = useState<PendingStaffInvite | null>(() => {
    const fromUrl = parseStaffInviteFromUrl();
    if (fromUrl) {
      savePendingStaffInvite(fromUrl);
      return fromUrl;
    }
    return getPendingStaffInvite();
  });
  const [staffPinSession, setStaffPinSession] = useState<StaffPinSession | null>(() =>
    getStaffPinSession()
  );
  const [staffInviteLockStoreId, setStaffInviteLockStoreIdState] = useState<string | null>(() =>
    getStaffInviteLockStoreId()
  );
  const [staffAuthError, setStaffAuthError] = useState<string | null>(null);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [isVerifyingStaffAccess, setIsVerifyingStaffAccess] = useState<boolean>(false);
  const [verifiedStaffStoreId, setVerifiedStaffStoreId] = useState<string | null>(() =>
    getStaffInviteLockStoreId()
  );
  const hasSyncedWorkerAccessRef = useRef<Set<string>>(new Set());
  const hasRefreshedActiveWorkerRef = useRef<Set<string>>(new Set());

  const [isClientDemoMode, setIsClientDemoMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (parseStaffInviteFromUrl()) {
        localStorage.removeItem(CLIENT_DEMO_MODE_KEY);
        return false;
      }
      const params = new URLSearchParams(window.location.search);
      const demoParam = (params.get('demo') || '').toLowerCase();
      if (demoParam === '1' || demoParam === 'true') {
        localStorage.setItem(CLIENT_DEMO_MODE_KEY, '1');
        return true;
      }
      return localStorage.getItem(CLIENT_DEMO_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [storeProfile, setStoreProfile] = useState<StoreSubscriptionProfile | null>(() => {
    const cached = safeGetJSON<StoreSubscriptionProfile | null>('rofani_pos_store_profile', null);
    const scope = getActiveTenantStoreId();
    const hydrated = loadUnifiedStoreSettings(scope, cached);
    if (!cached) {
      if (
        scope &&
        scope !== UNAUTHENTICATED_SCOPE_ID &&
        (hydrated.storeName || hydrated.phone || hydrated.paybillTillNumber || hydrated.address || hydrated.location)
      ) {
        return {
          id: scope,
          ownerUid: scope,
          ownerEmail: '',
          storeName: hydrated.storeName || 'Rofani POS',
          phone: hydrated.phone || '',
          ...(hydrated.kraPin ? { kraPin: hydrated.kraPin } : {}),
          ...(hydrated.paybillTillNumber
            ? {
                mpesaShortcode: hydrated.paybillTillNumber,
                tillNumber: hydrated.paybillTillNumber,
                mpesaTill: hydrated.paybillTillNumber,
              }
            : {}),
          ...(hydrated.address || hydrated.location
            ? {
                branchAddress: hydrated.address || hydrated.location,
                location: hydrated.location || hydrated.address,
                address: hydrated.address || hydrated.location,
              }
            : {}),
          ...(hydrated.city ? { branchCity: hydrated.city } : {}),
          ...(hydrated.businessType ? { businessType: hydrated.businessType } : {}),
          ...(hydrated.businessTypes?.length ? { businessTypes: hydrated.businessTypes } : {}),
          ...(hydrated.customBusinessLines?.length
            ? { customBusinessLines: hydrated.customBusinessLines }
            : {}),
          ...(hydrated.backupEmail ? { backupEmail: hydrated.backupEmail } : {}),
          locationPin: {
            address: hydrated.address || hydrated.location || '',
            city: hydrated.city || '',
            country: hydrated.country || 'Kenya',
            landmarkNote: hydrated.landmarkNote || undefined,
            latitude: hydrated.latitude ?? null,
            longitude: hydrated.longitude ?? null,
            googleMapsUrl: hydrated.googleMapsUrl || undefined,
          },
          planType: 'trial',
          subscriptionStatus: 'trial',
          expiresAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: hydrated.updatedAt || new Date().toISOString(),
          storeSettings: hydrated,
        };
      }
      return null;
    }
    const resolvedTill =
      hydrated.paybillTillNumber ||
      hydrated.tillNumber ||
      hydrated.mpesaTill ||
      cached.mpesaShortcode ||
      cached.tillNumber ||
      cached.mpesaTill ||
      '';
    const resolvedAddress =
      hydrated.address ||
      hydrated.location ||
      cached.locationPin?.address ||
      cached.branchAddress ||
      cached.address ||
      cached.location ||
      '';
    return {
      ...cached,
      ...(hydrated.storeName ? { storeName: hydrated.storeName } : {}),
      ...(hydrated.phone ? { phone: hydrated.phone } : {}),
      ...(hydrated.kraPin ? { kraPin: hydrated.kraPin } : {}),
      ...(resolvedTill
        ? { mpesaShortcode: resolvedTill, tillNumber: resolvedTill, mpesaTill: resolvedTill }
        : {}),
      ...(resolvedAddress
        ? { branchAddress: resolvedAddress, address: resolvedAddress, location: resolvedAddress }
        : {}),
      ...(hydrated.city ? { branchCity: hydrated.city } : {}),
      ...(hydrated.businessType ? { businessType: hydrated.businessType } : {}),
      ...(hydrated.businessTypes?.length ? { businessTypes: hydrated.businessTypes } : {}),
      ...(hydrated.customBusinessLines?.length
        ? { customBusinessLines: hydrated.customBusinessLines }
        : {}),
      ...(hydrated.backupEmail ? { backupEmail: hydrated.backupEmail } : {}),
      locationPin: {
        ...(cached.locationPin || {}),
        address: resolvedAddress,
        city: hydrated.city || cached.locationPin?.city || cached.branchCity || '',
        country: hydrated.country || cached.locationPin?.country || 'Kenya',
        landmarkNote: hydrated.landmarkNote || cached.locationPin?.landmarkNote,
        latitude: hydrated.latitude !== undefined ? hydrated.latitude : cached.locationPin?.latitude ?? null,
        longitude: hydrated.longitude !== undefined ? hydrated.longitude : cached.locationPin?.longitude ?? null,
        googleMapsUrl: hydrated.googleMapsUrl || cached.locationPin?.googleMapsUrl,
      },
      storeSettings: hydrated,
    };
  });
  const [isCheckingStoreProfile, setIsCheckingStoreProfile] = useState<boolean>(false);
  const [showPlansModal, setShowPlansModal] = useState<boolean>(false);
  const [showSuperAdminModal, setShowSuperAdminModal] = useState<boolean>(false);
  const [showSuggestFeatureModal, setShowSuggestFeatureModal] = useState<boolean>(false);
  const [activeBranchStoreId, setActiveBranchStoreIdState] = useState<string | null>(() =>
    getActiveBranchCloudStoreId()
  );
  const [groupBranches, setGroupBranches] = useState<StoreSubscriptionProfile[]>(() => {
    const cachedSess = safeGetJSON<{ uid?: string; isOwner?: boolean } | null>('rofani_pos_cached_cloud_session', null);
    if (!cachedSess?.uid) return [];
    const mappedPrimary = cachedSess.isOwner ? cachedSess.uid : getMappedStoreIdForUid(cachedSess.uid);
    return mappedPrimary ? getCachedGroupBranches(mappedPrimary) : [];
  });
  const [showMultiBranchModal, setShowMultiBranchModal] = useState<boolean>(false);
  const [plansTargetBranch, setPlansTargetBranch] = useState<StoreSubscriptionProfile | null>(null);
  const [showDesktopBranchMenu, setShowDesktopBranchMenu] = useState<boolean>(false);
  const [showMobileHeaderBranchMenu, setShowMobileHeaderBranchMenu] = useState<boolean>(false);

  const PENDING_REFERRAL_STORAGE_KEY = 'rofani_pending_referral_code';
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const urlRef = new URLSearchParams(window.location.search).get('ref');
      if (urlRef) {
        const clean = normalizeReferralCode(urlRef);
        if (clean) {
          localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
          return clean;
        }
      }
      return normalizeReferralCode(localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) || '');
    } catch {
      return '';
    }
  });
  const updatePendingReferralCode = (code: string) => {
    const clean = normalizeReferralCode(code);
    setPendingReferralCode(clean);
    try {
      if (clean) {
        localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      }
    } catch {}
  };

  const [referralRewardToast, setReferralRewardToast] = useState<{
    kind: 'reward' | 'welcome';
    message: string;
    subtext?: string;
  } | null>(null);
  const [welcomeBannerDismissedForStore, setWelcomeBannerDismissedForStore] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const hadPendingRedirect = isGoogleRedirectPending();
    if (hadPendingRedirect) {
      setIsRedirectResultLoading(true);
    }

    const redirectTimeoutId = hadPendingRedirect
      ? setTimeout(() => {
          if (mounted) {
            clearGoogleRedirectPending();
            setIsRedirectResultLoading(false);
          }
        }, 8000)
      : null;

    completeGoogleRedirectSignIn()
      .then((redirectUser) => {
        if (!mounted) return;
        if (redirectUser) {
          clearStaleSignOutAndDemoFlags();
          setIsClientDemoMode(false);
          setFirebaseUser(redirectUser);
          setHasAuthSettledFromFirebase(true);
          setIsFirebaseAuthReady(true);
          setAuthRedirectError(null);
        }
      })
      .catch((err: any) => {
        if (!mounted) return;
        const msg = err?.message || 'Google sign-in redirect did not complete. Please try again.';
        setAuthRedirectError(msg);
        if (getPendingStaffInvite() || parseStaffInviteFromUrl()) {
          setStaffAuthError(msg);
        }
      })
      .finally(() => {
        if (redirectTimeoutId) clearTimeout(redirectTimeoutId);
        clearGoogleRedirectPending();
        if (mounted) {
          setIsRedirectResultLoading(false);
        }
      });

    // Failsafe so new/unauthenticated visitors aren't stuck on loading screen;
    // never marks auth settled as null so cached sessions are not prematurely kicked out.
    const authTimeoutId = setTimeout(() => {
      if (mounted && !isGoogleRedirectPending()) {
        setIsFirebaseAuthReady(true);
      }
    }, 5000);

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!mounted) return;
      clearTimeout(authTimeoutId);
      setFirebaseUser(user);
      setHasAuthSettledFromFirebase(true);
      setIsFirebaseAuthReady(true);
      if (user && isAuthorizedCloudUser(user)) {
        clearStaleSignOutAndDemoFlags();
        setIsClientDemoMode(false);
        setAuthRedirectError(null);
        if (typeof window !== 'undefined') {
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('demo')) {
              url.searchParams.delete('demo');
              window.history.replaceState({}, '', url.toString());
            }
          } catch {}
        }
        const ownerFlag = isOwnerCloudUser(user);
        if (isSuperAdminEmail(user.email)) {
          // Super Admin always takes precedence over any stale worker/PIN cache (offline data untouched)
          clearStaffPinSession();
          clearStaffInviteLockStoreId();
          clearPendingStaffInvite();
          setStaffPinSession(null);
          setStaffInviteLockStoreIdState(null);
          setPendingStaffInvite(null);
          setVerifiedStaffStoreId(null);
          setStaffAuthError(null);
        }
        const sessionSnapshot = {
          uid: user.uid,
          email: user.email,
          isOwner: ownerFlag || isSuperAdminEmail(user.email),
        };
        setCachedCloudSession(sessionSnapshot);
        safeSetJSON(CACHED_CLOUD_SESSION_KEY, sessionSnapshot);
        if (ownerFlag || isSuperAdminEmail(user.email)) {
          try {
            localStorage.setItem(OFFLINE_OWNER_CACHE_AVAILABLE_KEY, '1');
            localStorage.setItem(VERIFIED_OWNER_CACHE_KEY, '1');
          } catch {}
        }
        setAllowOfflineOwnerMode(false);
      } else if (user === null && !isGoogleRedirectPending() && !allowOfflineOwnerModeRef.current) {
        setCachedCloudSession(null);
        safeSetJSON(CACHED_CLOUD_SESSION_KEY, undefined);
      }
    });
    return () => {
      mounted = false;
      clearTimeout(authTimeoutId);
      if (redirectTimeoutId) clearTimeout(redirectTimeoutId);
      unsubscribe();
    };
  }, []);

  const isSuperAdminEmailActive = Boolean(
    !isClientDemoMode && firebaseUser && isSuperAdminEmail(firebaseUser.email)
  );
  const isSuperAdminFirebaseUser = Boolean(
    isSuperAdminEmailActive && firebaseUser && firebaseUser.emailVerified
  );
  const isStaffInviteModeActive = Boolean(
    !isClientDemoMode &&
      !isSuperAdminEmailActive &&
      (pendingStaffInvite || staffPinSession || staffInviteLockStoreId)
  );
  const isOwnerAccount =
    !isClientDemoMode &&
    (isSuperAdminEmailActive ||
      (!isStaffInviteModeActive &&
        (isOwnerCloudUser(firebaseUser) ||
          (!hasAuthSettledFromFirebase && Boolean(cachedCloudSession?.isOwner)) ||
          (allowOfflineOwnerMode &&
            typeof window !== 'undefined' &&
            localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1'))));
  const isShopOwner =
    !manualWorkerSessionActive &&
    (isSuperAdminEmailActive ||
      (!isStaffInviteModeActive && isShopOwnerRole(currentUser)));
  isShopOwnerRef.current = isShopOwner;
  const isSuperAdmin = Boolean(isOwnerAccount && isShopOwner);
  const canManageBranches = !isStaffInviteModeActive && isShopOwner;

  // Auto-elevate Super Admin emails (nivajuma@gmail.com / rofanipos@gmail.com) ONLY if no manual worker session is active
  useEffect(() => {
    if (!isSuperAdminFirebaseUser || !firebaseUser) return;
    if (manualWorkerSessionActive) return;
    if (staffPinSession || staffInviteLockStoreId || pendingStaffInvite) {
      clearStaffPinSession();
      clearStaffInviteLockStoreId();
      clearPendingStaffInvite();
      setStaffPinSession(null);
      setStaffInviteLockStoreIdState(null);
      setPendingStaffInvite(null);
      setVerifiedStaffStoreId(null);
    }
    const activeCur = currentUserRef.current;
    if (!activeCur || !isShopOwnerRole(activeCur) || activeCur.isAdmin !== true) {
      const existingOwner = allUsersRef.current.find(
        (u) =>
          isSuperAdminEmail(u.email) ||
          (isShopOwnerRole(u) && u.status !== 'inactive')
      );
      const elevatedOwner: User = {
        ...(existingOwner || activeCur || {}),
        id: existingOwner?.id || 'usr-owner',
        name:
          (existingOwner?.name && existingOwner.name !== 'Store Account'
            ? existingOwner.name
            : '') ||
          firebaseUser.displayName ||
          'Owner',
        email: firebaseUser.email || existingOwner?.email || 'nivajuma@gmail.com',
        role: 'Admin',
        roles: ['Admin'],
        assignedRoles: ['Admin'],
        isAdmin: true,
        pin: existingOwner?.pin || masterPin || '',
        status: 'active',
        isActive: true,
      };
      currentUserRef.current = elevatedOwner;
      setCurrentUser(elevatedOwner);
      safeSetJSON('retail_pos_active_user', elevatedOwner);
    }
  }, [
    isSuperAdminFirebaseUser,
    manualWorkerSessionActive,
    firebaseUser?.email,
    firebaseUser?.displayName,
    staffPinSession,
    staffInviteLockStoreId,
    pendingStaffInvite,
    masterPin,
  ]);

  useEffect(() => {
    if (
      isOwnerOnlyFinancialTab(activeTab) &&
      !canUserAccessTab(currentUser, activeTab, isShopOwner) &&
      !temporarilyUnlockedTabs.has(activeTab as TabKey)
    ) {
      const blockedTab = activeTab;
      const allowedHome = getAllowedWorkerHomeTab(currentUser);
      setReportsNavIntent(null);
      setCashbookNavIntent(null);
      setShow9PmSummaryModal(false);
      setViewHistory((prev) =>
        prev.filter((t) => !isOwnerOnlyFinancialTab(t) || canUserAccessTab(currentUser, t, isShopOwner))
      );
      if (activeTab !== allowedHome) {
        activeTabRef.current = allowedHome;
        setRawActiveTab(allowedHome);
      }
      notifyOwnerAccessRequired(blockedTab);
    }
  }, [
    activeTab,
    isShopOwner,
    currentUser,
    isStaffInviteModeActive,
    temporarilyUnlockedTabs,
    getAllowedWorkerHomeTab,
    notifyOwnerAccessRequired,
  ]);
  const primaryCloudStoreId = isClientDemoMode
    ? CLIENT_DEMO_STORE_ID
    : staffPinSession?.storeId ||
      staffInviteLockStoreId ||
      getStoreIdForUser(firebaseUser) ||
      (isSuperAdminEmailActive ? firebaseUser?.uid || cachedCloudSession?.uid || OWNER_PRIMARY_STORE_ID : null) ||
      (firebaseUser &&
      storeProfile?.id &&
      storeProfile.ownerUid === firebaseUser.uid &&
      !storeProfile.isBranchStore
        ? storeProfile.id
        : null) ||
      (cachedCloudSession?.isOwner
        ? cachedCloudSession.uid
        : getMappedStoreIdForUid(cachedCloudSession?.uid)) ||
      (allowOfflineOwnerMode && storeProfile?.id ? storeProfile.id : null) ||
      null;
  const activeCloudStoreId = primaryCloudStoreId;
  const effectiveCloudStoreId = activeBranchStoreId || primaryCloudStoreId;
  const activeBranchProfile = useMemo(() => {
    if (effectiveCloudStoreId && groupBranches.length > 0) {
      const matched = groupBranches.find((b) => b.id === effectiveCloudStoreId);
      if (matched) return matched;
    }
    return storeProfile;
  }, [groupBranches, effectiveCloudStoreId, storeProfile]);
  const isCloudAuthReady =
    !isClientDemoMode &&
    isFirebaseAuthReady &&
    (isAuthorizedCloudUser(firebaseUser) ||
      Boolean(staffPinSession?.storeId && firebaseUser));
  // Strict manual-only sync: never auto-write to Firestore in the background.
  // All mutations save locally & queue into IndexedDB until the user explicitly taps Sync.
  const canAutoSyncCloud = () =>
    !MANUAL_SYNC_ONLY &&
    !isClientDemoMode &&
    !getIsQuotaExceeded() &&
    getIsOnline() &&
    (isAuthorizedCloudUser(auth.currentUser) ||
      Boolean(getStaffPinSession()?.storeId && auth.currentUser));
  const [isCloudQuotaExceeded, setIsCloudQuotaExceeded] = useState<boolean>(() => getIsQuotaExceeded());
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error' | 'quota_exceeded'>(() =>
    getIsQuotaExceeded() ? 'quota_exceeded' : 'offline'
  );
  const [showQuotaBanner, setShowQuotaBanner] = useState<boolean>(true);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [lastSyncDocCount, setLastSyncDocCount] = useState<number | null>(null);
  const [isContactsCacheHydrating, setIsContactsCacheHydrating] = useState<boolean>(false);

  useEffect(() => {
    return subscribeToQuotaExceeded((exceeded) => {
      setIsCloudQuotaExceeded(exceeded);
      if (exceeded) {
        setCloudSyncStatus('quota_exceeded');
        setShowQuotaBanner(true);
      } else {
        if (getSyncBackoffState().pauseReason === 'quota') {
          resetSyncBackoffState();
        }
        setCloudSyncStatus((prev) =>
          prev === 'quota_exceeded'
            ? typeof navigator !== 'undefined' && !navigator.onLine
              ? 'offline'
              : 'synced'
            : prev
        );
      }
    });
  }, []);

  // Strict 3-second maximum cap on any active cloud sync indicator
  useEffect(() => {
    if (cloudSyncStatus !== 'syncing') return;
    const syncSpinnerTimeout = setTimeout(() => {
      setCloudSyncStatus((prev) =>
        prev === 'syncing'
          ? getIsQuotaExceeded()
            ? 'quota_exceeded'
            : typeof navigator !== 'undefined' && !navigator.onLine
            ? 'offline'
            : 'synced'
          : prev
      );
    }, 3000);
    return () => clearTimeout(syncSpinnerTimeout);
  }, [cloudSyncStatus]);

  const prevTenantScopeRef = useRef<string>(getActiveTenantStoreId());
  const [isIdbProductsHydrated, setIsIdbProductsHydrated] = useState(false);

  const reloadAppStateForTenantScope = (
    targetScope: string,
    ownerMode: boolean,
    profileOverride?: StoreSubscriptionProfile | null
  ) => {
    const prevScope = getActiveTenantStoreId();
    const isDemoScope =
      targetScope === CLIENT_DEMO_STORE_ID ||
      targetScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const isOwnerScope = targetScope === OWNER_PRIMARY_STORE_ID || ownerMode;
    const isUnauthScope = targetScope === UNAUTHENTICATED_SCOPE_ID || !targetScope;
    const prevWasOwnerAlias =
      !isDemoScope &&
      !isUnauthScope &&
      Boolean(prevScope) &&
      prevScope !== UNAUTHENTICATED_SCOPE_ID &&
      !isClientDemoScope(prevScope) &&
      (prevScope === targetScope ||
        (ownerMode &&
          ((prevScope === OWNER_PRIMARY_STORE_ID && Boolean(firebaseUser?.uid) && targetScope === firebaseUser?.uid) ||
            (targetScope === OWNER_PRIMARY_STORE_ID && Boolean(firebaseUser?.uid) && prevScope === firebaseUser?.uid))));

    setActiveTenantStoreId(targetScope);
    setSyncConflicts([]);
    try {
      const persistedFps = safeGetJSON<string[]>(RESOLVED_CONFLICT_FPS_STORAGE_KEY, []);
      resolvedConflictFingerprintsRef.current = new Set(Array.isArray(persistedFps) ? persistedFps : []);
    } catch {
      resolvedConflictFingerprintsRef.current.clear();
    }
    userMutatedProductsRef.current = false;
    hasHydratedProductsFromIdbRef.current = false;
    hasHydratedCoreFromIdbRef.current = false;
    setIsIdbProductsHydrated(false);

    if (isUnauthScope) {
      productsRef.current = [];
      setProductsState([]);
      transactionsRef.current = [];
      setTransactionsState([]);
      customersRef.current = [];
      setCustomersState([]);
      setCustomerDeposits([]);
      setCustomerComplaints([]);
      setCustomerReturns([]);
      suppliersRef.current = [];
      setSuppliersState([]);
      expensesRef.current = [];
      setExpensesState([]);
      setAttendanceRecords([]);
      cashTransactionsRef.current = [];
      setCashTransactions([]);
      bankAccountsRef.current = [];
      setBankAccounts([]);
      recycleBinRef.current = [];
      setRecycleBin([]);
      closedFinancialYearsRef.current = [];
      setClosedFinancialYears([]);
      setRestockRecords([]);
      setPurchaseOrdersState([]);
      setPurchaseReturnsState([]);
      setCommissionPayouts([]);
      setSalaryPayouts([]);
      setWorkerLoans([]);
      setFinancingFacilities([]);
      setOffers([]);
      setStockAudits([]);
      setBadStockRecords([]);
      setOnlineOrders([]);
      setStockTransfers([]);
      setScanLogs([]);
      setAuditLogs([]);
      allUsersRef.current = [];
      setAllUsersState([]);
      setCurrentUser({
        id: 'usr-guest',
        name: 'Store Account',
        role: 'Admin',
        roles: ['Admin'],
        email: '',
        pin: '',
        status: 'active',
      });
      setCategories([]);
      setStores([]);
      setActiveStoreId('store-main');
      setGroupBranches([]);
      setStoreProfile(null);
      setOwnerRecoveryEmail('');
      hasHydratedCoreFromIdbRef.current = true;
      setIsIdbProductsHydrated(true);
      return;
    }

    if (!isDemoScope) {
      scrubSeededDemoFinancialsForLiveScope(targetScope);
    }

    const loadArr = <T,>(key: string, demoFallback: T[]): T[] => {
      try {
        const raw = readTenantStorageRaw(key, targetScope);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed as T[];
        }
      } catch {}
      // Only isolated Demo sandboxes may seed starter arrays; live stores never fall back to old seed records
      return isDemoScope ? demoFallback : [];
    };

    const loadDualArr = <T,>(primaryKey: string, secondaryKey: string, demoFallback: T[]): T[] => {
      const p1 = loadArr<T>(primaryKey, []);
      const p2 = loadArr<T>(secondaryKey, []);
      if (p1.length > 0 && p2.length > 0) {
        const map = new Map<string, any>();
        (p1 as any[]).forEach((x) => {
          if (x?.id) map.set(x.id, x);
        });
        (p2 as any[]).forEach((x) => {
          if (x?.id && !map.has(x.id)) map.set(x.id, x);
        });
        return Array.from(map.values()) as T[];
      }
      if (p1.length > 0) return p1;
      if (p2.length > 0) return p2;
      return isDemoScope ? demoFallback : [];
    };

    const nextProducts = mergeProductListsByTimestamp(
      normalizeProductsList(loadArr<Product>('retail_pos_products', INITIAL_PRODUCTS)),
      [],
      getDeletedProductIds(),
      getPendingProductMap()
    );
    productsRef.current = nextProducts;
    setProductsState(nextProducts);

    const nextSales = normalizeTransactionsList(
      loadDualArr<Transaction>(
        'retail_pos_transactions',
        'pos_store_sales',
        buildFreshDemoTransactions()
      )
    );
    nextSales.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    transactionsRef.current = nextSales;
    setTransactionsState(nextSales);

    const loadedCustomers = loadArr<Customer>('retail_pos_customers', INITIAL_CUSTOMERS);
    const nextCustomers =
      loadedCustomers.length > 0
        ? loadedCustomers
        : prevWasOwnerAlias && customersRef.current.length > 0
        ? customersRef.current
        : [];
    customersRef.current = nextCustomers;
    setCustomersState(nextCustomers);

    setCustomerDeposits(
      loadArr<CustomerDepositRecord>(
        'retail_pos_customer_deposits',
        buildFreshDemoCustomerDeposits()
      )
    );
    setCustomerComplaints(
      loadArr<CustomerComplaint>(
        'retail_pos_customer_complaints',
        buildFreshDemoCustomerComplaints()
      )
    );
    setCustomerReturns(
      loadArr<CustomerReturnRecord>(
        'retail_pos_customer_returns',
        buildFreshDemoCustomerReturns()
      )
    );

    const loadedSuppliers = loadArr<Supplier>('retail_pos_suppliers', INITIAL_SUPPLIERS);
    const nextSuppliers =
      loadedSuppliers.length > 0
        ? loadedSuppliers
        : prevWasOwnerAlias && suppliersRef.current.length > 0
        ? suppliersRef.current
        : [];
    suppliersRef.current = nextSuppliers;
    setSuppliersState(nextSuppliers);

    const nextExpenses = normalizeExpensesList(
      loadArr<Expense>(
        'retail_pos_expenses',
        buildFreshDemoExpenses()
      )
    );
    expensesRef.current = nextExpenses;
    setExpensesState(nextExpenses);

    setAttendanceRecords(
      loadArr<AttendanceRecord>(
        'retail_pos_attendance',
        buildFreshDemoAttendance()
      )
    );
    const nextCashTransactions = loadArr<CashTransaction>('retail_pos_cash_transactions', INITIAL_CASH_TRANSACTIONS);
    cashTransactionsRef.current = nextCashTransactions;
    setCashTransactions(nextCashTransactions);
    const nextBankAccounts = loadArr<BankAccount>('retail_pos_bank_accounts', []);
    bankAccountsRef.current = nextBankAccounts;
    setBankAccounts(nextBankAccounts);
    const nowScopeMs = Date.now();
    const nextRecycleBin = loadArr<RecycleBinEntry>('retail_pos_recycle_bin', []).filter((entry) => {
      if (!entry?.id) return false;
      const expMs = Date.parse(entry.expiresAt || '');
      return !Number.isFinite(expMs) || expMs > nowScopeMs;
    });
    recycleBinRef.current = nextRecycleBin;
    setRecycleBin(nextRecycleBin);
    const nextClosedFinancialYears = loadArr<ClosedFinancialYear>('retail_pos_closed_fy', []);
    closedFinancialYearsRef.current = nextClosedFinancialYears;
    setClosedFinancialYears(nextClosedFinancialYears);
    setRestockRecords(loadArr<RestockRecord>('retail_pos_restock_records', INITIAL_RESTOCK_RECORDS));
    const nextPurchaseOrders = loadArr<PurchaseOrder>('retail_pos_purchase_orders', INITIAL_PURCHASE_ORDERS);
    purchaseOrdersRef.current = nextPurchaseOrders;
    setPurchaseOrdersState(nextPurchaseOrders);
    setPurchaseReturnsState(loadArr<PurchaseReturnRecord>('retail_pos_purchase_returns', []));
    setCommissionPayouts(loadArr<StaffCommissionPayout>('retail_pos_commission_payouts', INITIAL_COMMISSION_PAYOUTS));
    setSalaryPayouts(loadArr<WorkerSalaryPayout>('retail_pos_salary_payouts', []));
    setWorkerLoans(loadArr<WorkerLoan>('retail_pos_worker_loans', INITIAL_WORKER_LOANS));
    setFinancingFacilities(loadArr<FinancingFacility>('retail_pos_financing_facilities', INITIAL_FINANCING_FACILITIES));
    setOffers(loadArr<OfferDeal>('retail_pos_offers', INITIAL_OFFERS));
    setStockAudits(loadArr<StockCountAudit>('retail_pos_stock_audits', []));
    setStockAuditLogs(loadArr<StockAuditLog>('retail_pos_stock_audit_logs', []));
    setStockLogs(loadArr<StockLogEntry>('retail_pos_stock_logs', []));
    setBadStockRecords(loadArr<BadStockRecord>('retail_pos_bad_stock', []));
    setOnlineOrders(loadArr<OnlineOrder>('retail_pos_online_orders', INITIAL_ONLINE_ORDERS));
    setStockTransfers(loadArr<StockTransferRecord>('retail_pos_stock_transfers', INITIAL_STOCK_TRANSFERS));
    setScanLogs(loadArr<BarcodeScanLog>('retail_pos_barcode_scan_logs', INITIAL_BARCODE_SCAN_LOGS));
    setAuditLogs(loadAuditLogsFromStorage());
    setCategories(loadArr<any>('retail_pos_categories_v2', INITIAL_CATEGORIES));
    setOwnerRecoveryEmail(
      safeGetJSON('retail_pos_recovery_email', isOwnerScope ? 'NivaJuma@gmail.com' : '')
    );

    const loadedUsers = normalizeUsersList(
      loadDualArr<User>('retail_pos_users', 'pos_store_staff_users', INITIAL_USERS)
    );
    allUsersRef.current = loadedUsers;
    setAllUsersState(loadedUsers);

    const isSuperAdminNow = Boolean(
      firebaseUser && isSuperAdminEmail(firebaseUser.email) && firebaseUser.emailVerified
    );
    const isStaffScopeMode = Boolean(
      !isDemoScope &&
        !isUnauthScope &&
        !isSuperAdminNow &&
        (staffPinSession || staffInviteLockStoreId || pendingStaffInvite)
    );
    const savedActiveUser = normalizeUserRecord(safeGetJSON<User | null>('retail_pos_active_user', null));
    const rawNextActiveUser =
      savedActiveUser && (loadedUsers.length === 0 || loadedUsers.some((u) => u.id === savedActiveUser.id))
        ? savedActiveUser
        : loadedUsers[0];
    const nextActiveUser = isStaffScopeMode
      ? sanitizeWorkerAsCashierSessionUser(rawNextActiveUser || null, {
          name: staffPinSession?.workerName || firebaseUser?.displayName || 'Staff Member',
          email: firebaseUser?.email || '',
        })
      : rawNextActiveUser;
    if (nextActiveUser) {
      setCurrentUser(nextActiveUser);
    }

    if (isDemoScope) {
      hasHydratedProductsFromIdbRef.current = true;
      hasHydratedCoreFromIdbRef.current = true;
      setIsIdbProductsHydrated(true);
    } else {
      hydrateAllCollectionsFromIDB(targetScope, true);
    }

    const defaultPinReq = isOwnerScope && !isDemoScope && !isStaffScopeMode ? true : false;
    const savedPinReq = isDemoScope || isStaffScopeMode
      ? false
      : safeGetJSON<boolean>('retail_pos_require_pin_startup', defaultPinReq);
    setRequirePinOnStartup(savedPinReq);
    const savedMasterPin =
      (profileOverride?.masterPin || '').trim() ||
      safeGetJSON<string>('retail_pos_master_pin', '').trim();
    setMasterPin(isDemoScope && !savedMasterPin ? '1234' : savedMasterPin);
    setIsTerminalLocked(
      isDemoScope || isStaffScopeMode
        ? false
        : safeGetJSON<boolean>('retail_pos_terminal_locked', savedPinReq)
    );

    const savedSettings = loadUnifiedStoreSettings(targetScope, profileOverride);
    const savedStores = safeGetJSON<StoreLocation[] | null>('retail_pos_stores', null);
    if (savedStores && Array.isArray(savedStores) && savedStores.length > 0) {
      setStores(
        savedStores.map((s, idx) =>
          idx === 0 || s.id === 'store-main'
            ? {
                ...s,
                name: savedSettings.storeName || s.name,
                phone: savedSettings.phone || s.phone,
                address: savedSettings.address || s.address,
                city: savedSettings.city || s.city,
                country: savedSettings.country || s.country,
                landmarkNote: savedSettings.landmarkNote || s.landmarkNote,
                latitude: savedSettings.latitude !== undefined ? savedSettings.latitude : s.latitude,
                longitude: savedSettings.longitude !== undefined ? savedSettings.longitude : s.longitude,
                googleMapsUrl: savedSettings.googleMapsUrl || s.googleMapsUrl,
                whatsappPhone: savedSettings.whatsappPhone || s.whatsappPhone,
              }
            : s
        )
      );
    } else if (isDemoScope) {
      setStores(buildDemoLocations(profileOverride?.storeName || 'Rofani Demo Flagship'));
    } else {
      setStores([
        {
          id: 'store-main',
          name:
            savedSettings.storeName ||
            profileOverride?.storeName ||
            (isOwnerScope ? 'Rofani POS' : 'My Store'),
          code: 'MAIN-01',
          city: savedSettings.city || '',
          address: savedSettings.address || '',
          country: savedSettings.country || 'Kenya',
          landmarkNote: savedSettings.landmarkNote,
          latitude: savedSettings.latitude ?? null,
          longitude: savedSettings.longitude ?? null,
          googleMapsUrl: savedSettings.googleMapsUrl,
          phone: savedSettings.phone || profileOverride?.phone || '',
          whatsappPhone: savedSettings.whatsappPhone || savedSettings.phone || profileOverride?.phone || '',
          isMainBranch: true,
          active: true,
        },
      ]);
    }
    setActiveStoreId(safeGetJSON<string>('retail_pos_active_store_id', 'store-main') || 'store-main');
  };

  // Synchronize active tenant scope, reload isolated state, and bind Firestore stores/{storeId}
  useEffect(() => {
    if (isClientDemoMode) {
      const hasSeededDemo = Boolean(
        readTenantStorageRaw('retail_pos_products', CLIENT_DEMO_STORE_ID)
      );
      let demoBranches = getCachedGroupBranches(CLIENT_DEMO_STORE_ID);
      let defaultMainProfile: StoreSubscriptionProfile;
      if (!hasSeededDemo || demoBranches.length === 0) {
        const seeded = seedClientDemoSandbox();
        defaultMainProfile = seeded.mainProfile;
        demoBranches = seeded.branches;
      } else {
        defaultMainProfile =
          demoBranches.find((b) => b.id === CLIENT_DEMO_STORE_ID) ||
          createClientDemoProfiles().mainProfile;
      }

      const validDemoScope =
        activeBranchStoreId &&
        (activeBranchStoreId === CLIENT_DEMO_STORE_ID ||
          activeBranchStoreId.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`))
          ? activeBranchStoreId
          : CLIENT_DEMO_STORE_ID;
      const activeDemoBranch =
        demoBranches.find((b) => b.id === validDemoScope) || defaultMainProfile;

      if (prevTenantScopeRef.current !== validDemoScope) {
        prevTenantScopeRef.current = validDemoScope;
        reloadAppStateForTenantScope(validDemoScope, false, activeDemoBranch);
      } else {
        setActiveTenantStoreId(validDemoScope);
      }

      setStoreProfile(activeDemoBranch);
      setGroupBranches(demoBranches);
      setIsCheckingStoreProfile(false);
      setIsTerminalLocked(false);
      return;
    }

    if (!isFirebaseAuthReady && !staffPinSession) return;

    const isAuthorized = Boolean(firebaseUser && isAuthorizedCloudUser(firebaseUser));
    const isSuperAdminNow = Boolean(
      isAuthorized && firebaseUser && isSuperAdminEmail(firebaseUser.email)
    );
    const isStaffInviteSession = Boolean(
      !isSuperAdminNow && (pendingStaffInvite || staffPinSession || staffInviteLockStoreId)
    );
    const isOwnerFirebaseUser = Boolean(
      isAuthorized && !isStaffInviteSession && (isOwnerCloudUser(firebaseUser) || isSuperAdminNow)
    );
    if (
      isAuthorized &&
      firebaseUser &&
      !isStaffInviteSession &&
      !isSuperAdminNow &&
      storeProfile?.ownerUid &&
      storeProfile.ownerUid !== firebaseUser.uid &&
      storeProfile.id !== OWNER_PRIMARY_STORE_ID
    ) {
      setStoreProfile(null);
      safeSetJSON('rofani_pos_store_profile', undefined);
    }

    const activeStaffBoundStoreId =
      pendingStaffInvite?.storeId || staffPinSession?.storeId || staffInviteLockStoreId || null;

    const mappedClientStoreId =
      isStaffInviteSession && activeStaffBoundStoreId
        ? activeStaffBoundStoreId
        : isAuthorized && !isOwnerFirebaseUser
        ? getStoreIdForUser(firebaseUser) ||
          (storeProfile?.id &&
          storeProfile.ownerUid === firebaseUser?.uid &&
          !storeProfile.isBranchStore
            ? storeProfile.id
            : null)
        : null;
    const nextCloudStoreId = isOwnerFirebaseUser
      ? firebaseUser!.uid
      : mappedClientStoreId;

    let nextLocalScope = UNAUTHENTICATED_SCOPE_ID;

    if (isOwnerFirebaseUser && firebaseUser) {
      const validOwnerBranch =
        activeBranchStoreId &&
        activeBranchStoreId.startsWith(`${firebaseUser.uid}_br_`)
          ? activeBranchStoreId
          : null;
      if (activeBranchStoreId && !validOwnerBranch && activeBranchStoreId !== firebaseUser.uid) {
        setActiveBranchCloudStoreId(null);
        setActiveBranchStoreIdState(null);
      }
      nextLocalScope = validOwnerBranch || OWNER_PRIMARY_STORE_ID;
      try {
        localStorage.setItem(VERIFIED_OWNER_CACHE_KEY, '1');
      } catch {}
    } else if (staffPinSession?.storeId && !isAuthorized) {
      nextLocalScope = staffPinSession.storeId;
    } else if (isAuthorized) {
      if (nextCloudStoreId) {
        const validBranchScope =
          activeBranchStoreId &&
          (activeBranchStoreId === nextCloudStoreId ||
            activeBranchStoreId.startsWith(`${nextCloudStoreId}_br_`))
            ? activeBranchStoreId
            : null;
        if (activeBranchStoreId && !validBranchScope) {
          setActiveBranchCloudStoreId(null);
          setActiveBranchStoreIdState(null);
        }
        nextLocalScope = validBranchScope || nextCloudStoreId;
      } else {
        // Non-owner user without a mapped storeId stays isolated on __unauthenticated__ until cloud profile resolves or onboarding completes
        nextLocalScope = UNAUTHENTICATED_SCOPE_ID;
      }
    } else if (!hasAuthSettledFromFirebase && cachedCloudSession?.uid) {
      // Firebase Auth is still hydrating on a slow mobile/cold start — preserve cached session scope
      if (cachedCloudSession.isOwner) {
        const validCachedOwnerBranch =
          activeBranchStoreId &&
          activeBranchStoreId.startsWith(`${cachedCloudSession.uid}_br_`)
            ? activeBranchStoreId
            : null;
        nextLocalScope = validCachedOwnerBranch || OWNER_PRIMARY_STORE_ID;
      } else {
        const cachedClientPrimary = getMappedStoreIdForUid(cachedCloudSession.uid);
        if (cachedClientPrimary) {
          const validCachedBranch =
            activeBranchStoreId &&
            (activeBranchStoreId === cachedClientPrimary ||
              activeBranchStoreId.startsWith(`${cachedClientPrimary}_br_`))
              ? activeBranchStoreId
              : null;
          nextLocalScope = validCachedBranch || cachedClientPrimary;
        }
      }
    } else if (
      allowOfflineOwnerMode &&
      typeof window !== 'undefined' &&
      localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1'
    ) {
      nextLocalScope = activeBranchStoreId || OWNER_PRIMARY_STORE_ID;
    }

    if (
      !hasAuthSettledFromFirebase &&
      nextLocalScope === UNAUTHENTICATED_SCOPE_ID &&
      prevTenantScopeRef.current &&
      prevTenantScopeRef.current !== UNAUTHENTICATED_SCOPE_ID
    ) {
      nextLocalScope = prevTenantScopeRef.current;
    }

    if (prevTenantScopeRef.current !== nextLocalScope) {
      prevTenantScopeRef.current = nextLocalScope;
      const branchMatch = groupBranches.find((b) => b.id === nextLocalScope) || null;
      reloadAppStateForTenantScope(
        nextLocalScope,
        nextLocalScope === OWNER_PRIMARY_STORE_ID,
        branchMatch
      );
    } else {
      setActiveTenantStoreId(nextLocalScope);
    }

    if (!isAuthorized) {
      setIsCheckingStoreProfile(false);
      // Only wipe cached store profile once Firebase Auth has genuinely confirmed user === null
      // and no active Staff PIN session is bound to the store.
      if (hasAuthSettledFromFirebase && !allowOfflineOwnerMode && !staffPinSession) {
        setStoreProfile(null);
        safeSetJSON('rofani_pos_store_profile', undefined);
      }
      return;
    }

    let cancelled = false;

    const applyStoreProfileToWorkspace = (rawProf: StoreSubscriptionProfile | null) => {
      if (cancelled) return;
      if (!rawProf) {
        setStoreProfile(null);
        return;
      }

      const existingRef = storeProfileRef.current;
      const prof =
        existingRef && existingRef.id === rawProf.id
          ? mergeStoreProfilesNonEmpty(existingRef, rawProf)
          : rawProf;

      const hydratedSettings = loadUnifiedStoreSettings(prof.id, prof);
      const resolvedFeatures =
        hydratedSettings.features || prof.features || loadShopFeatures(prof.id);
      const cleanProfileStoreName = hydratedSettings.storeName
        ? isLegacyRofaniStoreBrand(hydratedSettings.storeName)
          ? 'Rofani POS'
          : hydratedSettings.storeName
        : isLegacyRofaniStoreBrand(prof.storeName)
        ? 'Rofani POS'
        : prof.storeName || 'Rofani POS';

      const resolvedTill =
        hydratedSettings.paybillTillNumber ||
        hydratedSettings.tillNumber ||
        hydratedSettings.mpesaTill ||
        prof.mpesaShortcode ||
        prof.tillNumber ||
        prof.mpesaTill ||
        '';
      const resolvedAddress =
        hydratedSettings.address ||
        hydratedSettings.location ||
        prof.locationPin?.address ||
        prof.branchAddress ||
        prof.address ||
        prof.location ||
        '';
      const resolvedCity = hydratedSettings.city || prof.locationPin?.city || prof.branchCity || '';

      const hydratedProfile: StoreSubscriptionProfile = {
        ...prof,
        storeName: cleanProfileStoreName,
        phone: hydratedSettings.phone || prof.phone || '',
        ...(hydratedSettings.kraPin ? { kraPin: hydratedSettings.kraPin } : {}),
        ...(resolvedTill
          ? {
              mpesaShortcode: resolvedTill,
              tillNumber: resolvedTill,
              mpesaTill: resolvedTill,
            }
          : {}),
        ...(resolvedAddress
          ? {
              branchAddress: resolvedAddress,
              address: resolvedAddress,
              location: resolvedAddress,
            }
          : {}),
        ...(resolvedCity ? { branchCity: resolvedCity } : {}),
        ...(hydratedSettings.businessType ? { businessType: hydratedSettings.businessType } : {}),
        ...(hydratedSettings.businessTypes?.length
          ? { businessTypes: hydratedSettings.businessTypes }
          : {}),
        ...(hydratedSettings.customBusinessLines?.length
          ? { customBusinessLines: hydratedSettings.customBusinessLines }
          : {}),
        ...(hydratedSettings.backupEmail ? { backupEmail: hydratedSettings.backupEmail } : {}),
        ...(typeof hydratedSettings.emailAutoBackupEnabled === 'boolean'
          ? { emailAutoBackupEnabled: hydratedSettings.emailAutoBackupEnabled }
          : {}),
        ...(hydratedSettings.backupScheduleTime
          ? { backupScheduleTime: hydratedSettings.backupScheduleTime }
          : {}),
        ...(hydratedSettings.notificationPreferences
          ? { notificationPreferences: hydratedSettings.notificationPreferences }
          : {}),
        ...(hydratedSettings.onlineStoreSettings
          ? { onlineStoreSettings: hydratedSettings.onlineStoreSettings }
          : {}),
        ...(resolvedFeatures ? { features: resolvedFeatures } : {}),
        locationPin: {
          ...(prof.locationPin || {}),
          address: resolvedAddress,
          city: resolvedCity,
          country: hydratedSettings.country || prof.locationPin?.country || 'Kenya',
          landmarkNote: hydratedSettings.landmarkNote || prof.locationPin?.landmarkNote,
          latitude:
            hydratedSettings.latitude !== undefined
              ? hydratedSettings.latitude
              : prof.locationPin?.latitude ?? null,
          longitude:
            hydratedSettings.longitude !== undefined
              ? hydratedSettings.longitude
              : prof.locationPin?.longitude ?? null,
          googleMapsUrl: hydratedSettings.googleMapsUrl || prof.locationPin?.googleMapsUrl,
        },
        storeSettings: {
          ...hydratedSettings,
          storeName: cleanProfileStoreName,
        },
      };

      setStoreProfile(hydratedProfile);
      safeSetJSON('rofani_pos_store_profile', hydratedProfile);
      void saveToIDB(`rofani_idb_store_profile_${hydratedProfile.id}`, hydratedProfile);
      void saveToIDB(
        resolveTenantStorageKey('rofani_pos_store_profile', getActiveTenantStoreId()),
        hydratedProfile
      );
      if (typeof hydratedProfile.masterPin === 'string' && hydratedProfile.masterPin.trim().length >= 4) {
        const cloudMaster = hydratedProfile.masterPin.trim();
        setMasterPin(cloudMaster);
        safeSetJSON('retail_pos_master_pin', cloudMaster);
        safeSetJSON('rofani_app_pin', cloudMaster);
      }
      saveUnifiedStoreSettingsLocal(prof.id, {
        ...hydratedSettings,
        storeName: cleanProfileStoreName,
      });

      if (hydratedProfile.businessTypes && hydratedProfile.businessTypes.length > 0) {
        const cleanTypes = normalizeBusinessTypesList(
          hydratedProfile.businessTypes,
          hydratedProfile.businessType
        );
        safeSetJSON(getScopedSettingKey('rofani_pos_business_types', prof.id), cleanTypes);
        safeSetJSON('rofani_pos_business_types', cleanTypes);
        safeSetJSON('rofani_pos_business_type', cleanTypes[0]);
      } else if (hydratedProfile.businessType && isValidBusinessTypeId(hydratedProfile.businessType)) {
        safeSetJSON('rofani_pos_business_type', hydratedProfile.businessType);
        safeSetJSON(
          getScopedSettingKey('rofani_pos_business_types', prof.id),
          [hydratedProfile.businessType]
        );
        safeSetJSON('rofani_pos_business_types', [hydratedProfile.businessType]);
      }
      if (Array.isArray(hydratedProfile.customBusinessLines)) {
        const cleanCustom = normalizeCustomBusinessLines(hydratedProfile.customBusinessLines);
        safeSetJSON(getScopedSettingKey('rofani_pos_custom_business_lines', prof.id), cleanCustom);
        safeSetJSON('rofani_pos_custom_business_lines', cleanCustom);
      }
      if (hydratedProfile.skipLegacySeed) {
        safeSetJSON('rofani_pos_blank_mode', true);
      }
      if (hydratedProfile.preferredLabelSizeId) {
        safeSetJSON('retail_pos_print_format_id', hydratedProfile.preferredLabelSizeId);
      }
      if (hydratedProfile.businessCard) {
        safeSetJSON(BUSINESS_CARD_STORAGE_KEY, hydratedProfile.businessCard);
      }
      if (hydratedProfile.features) {
        syncShopFeaturesToModuleSettings(hydratedProfile.features, hydratedProfile.id);
      }
      if (hydratedProfile.notificationPreferences) {
        const isDefScope =
          !hydratedProfile.id ||
          hydratedProfile.id === 'default' ||
          hydratedProfile.id === 'store-main' ||
          hydratedProfile.id === 'rofani-pos';
        const lowKey = isDefScope
          ? 'rofani_settings_low_stock_threshold'
          : `rofani_settings_low_stock_threshold_${hydratedProfile.id}`;
        const restockKey = isDefScope
          ? 'rofani_settings_restock_alerts'
          : `rofani_settings_restock_alerts_${hydratedProfile.id}`;
        safeSetJSON(
          lowKey,
          Math.max(0, Number(hydratedProfile.notificationPreferences.lowStockThreshold) || 0)
        );
        safeSetJSON(
          restockKey,
          Boolean(hydratedProfile.notificationPreferences.enableRestockAlerts)
        );
        const curControls = loadShopProtectionSettings(hydratedProfile.id);
        saveShopProtectionSettingsLocal(
          {
            ...curControls,
            alertOnSaleEditDelete: Boolean(
              hydratedProfile.notificationPreferences.alertOnSaleEditDelete
            ),
            alertOnAnySale: Boolean(hydratedProfile.notificationPreferences.alertOnAnySale),
            enable9PmDailySummary: Boolean(
              hydratedProfile.notificationPreferences.enable9PmDailySummary
            ),
          },
          hydratedProfile.id
        );
      }
      if (
        hydratedProfile.backupEmail ||
        typeof hydratedProfile.emailAutoBackupEnabled === 'boolean' ||
        hydratedProfile.dismissedBackupBannerDate ||
        hydratedProfile.lastAutoBackupDate
      ) {
        const cleanProfEmail = (hydratedProfile.backupEmail || '').trim();
        if (cleanProfEmail) {
          safeSetJSON('rofani_pos_backup_email', cleanProfEmail);
        }
        if (hydratedProfile.dismissedBackupBannerDate) {
          safeSetJSON(
            'rofani_pos_dismissed_backup_banner_date',
            hydratedProfile.dismissedBackupBannerDate
          );
        }
        const currentLocalBackupCfg = getBackupSettings();
        const resolvedEmail = cleanProfEmail || (currentLocalBackupCfg.recipientEmail || '').trim();
        const autoEnabled =
          typeof hydratedProfile.emailAutoBackupEnabled === 'boolean'
            ? hydratedProfile.emailAutoBackupEnabled
            : currentLocalBackupCfg.enabled;

        let resolvedLastSentDate = currentLocalBackupCfg.lastSentDate;
        if (hydratedProfile.lastAutoBackupDate) {
          const rawAuto = String(hydratedProfile.lastAutoBackupDate).trim();
          const parsedAuto = /^\d{4}-\d{2}-\d{2}$/.test(rawAuto)
            ? rawAuto
            : (() => {
                const d = new Date(rawAuto);
                return Number.isNaN(d.getTime()) ? '' : getLocalDateString(d);
              })();
          if (parsedAuto && (!resolvedLastSentDate || parsedAuto > resolvedLastSentDate)) {
            resolvedLastSentDate = parsedAuto;
          }
        }

        saveBackupSettings({
          ...(resolvedEmail ? { recipientEmail: resolvedEmail } : {}),
          ...(cleanProfEmail
            ? { recipientEmailConfirmed: hydratedProfile.backupEmailConfirmed !== false }
            : autoEnabled && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)
            ? { recipientEmailConfirmed: true }
            : {}),
          enabled: autoEnabled,
          ...(resolvedLastSentDate ? { lastSentDate: resolvedLastSentDate } : {}),
          ...(hydratedProfile.dismissedBackupBannerDate
            ? { dismissedBackupBannerDate: hydratedProfile.dismissedBackupBannerDate }
            : {}),
        });

        const todayLocal = getLocalDateString();
        if (
          hydratedProfile.dismissedBackupBannerDate === todayLocal ||
          (Boolean(resolvedEmail) && autoEnabled)
        ) {
          setBackupBanner((prev) => (prev?.type === 'info' ? null : prev));
        }
      }

      const locPin = hydratedProfile.locationPin;
      const onlineWhatsapp =
        hydratedProfile.onlineStoreSettings?.whatsappPhone || hydratedSettings.whatsappPhone;
      setStores((prev) => {
        if (!prev || prev.length === 0) {
          return [
            {
              id: 'store-main',
              name: cleanProfileStoreName,
              code: 'MAIN-01',
              city: locPin?.city || hydratedProfile.branchCity || '',
              address: locPin?.address || hydratedProfile.branchAddress || '',
              country: locPin?.country || 'Kenya',
              landmarkNote: locPin?.landmarkNote,
              latitude: typeof locPin?.latitude === 'number' ? locPin.latitude : null,
              longitude: typeof locPin?.longitude === 'number' ? locPin.longitude : null,
              googleMapsUrl: locPin?.googleMapsUrl,
              phone: hydratedProfile.phone || '',
              whatsappPhone: onlineWhatsapp || hydratedProfile.phone || '',
              isMainBranch: true,
              active: true,
            },
          ];
        }
        return prev.map((s, idx) => {
          if (idx === 0 || s.id === 'store-main') {
            const nextName =
              cleanProfileStoreName && cleanProfileStoreName !== 'Rofani POS'
                ? cleanProfileStoreName
                : isOwnerCloudUser(firebaseUser)
                ? isLegacyRofaniStoreBrand(s.name)
                  ? 'Rofani POS'
                  : s.name || 'Rofani POS'
                : cleanProfileStoreName || s.name;
            return {
              ...s,
              name: nextName,
              phone: hydratedProfile.phone || s.phone,
              ...(locPin
                ? {
                    address: locPin.address || s.address,
                    city: locPin.city || s.city,
                    country: locPin.country || s.country,
                    landmarkNote: locPin.landmarkNote ?? s.landmarkNote,
                    latitude:
                      locPin.latitude !== undefined && locPin.latitude !== null
                        ? locPin.latitude
                        : s.latitude,
                    longitude:
                      locPin.longitude !== undefined && locPin.longitude !== null
                        ? locPin.longitude
                        : s.longitude,
                    googleMapsUrl: locPin.googleMapsUrl ?? s.googleMapsUrl,
                  }
                : {}),
              ...(onlineWhatsapp ? { whatsappPhone: onlineWhatsapp } : {}),
            };
          }
          return isOwnerCloudUser(firebaseUser) && isLegacyRofaniStoreBrand(s.name)
            ? { ...s, name: 'Rofani POS' }
            : s;
        });
      });
    };

    const runReferralReconciliation = (targetStoreId: string) => {
      if (!targetStoreId || !canAttemptCloudRead()) return;
      const refCheckKey = `rofani_ref_check_ts_${targetStoreId}`;
      try {
        const lastCheck = Number(localStorage.getItem(refCheckKey) || 0);
        if (lastCheck > 0 && Date.now() - lastCheck < 30 * 60 * 1000) return;
        localStorage.setItem(refCheckKey, String(Date.now()));
      } catch {}
      reconcileIncomingReferralRewards(targetStoreId)
        .then((res) => {
          if (cancelled || res.newlyAppliedCount <= 0) return;
          if (res.updatedProfile) {
            applyStoreProfileToWorkspace(res.updatedProfile);
          }
          setReferralRewardToast({
            kind: 'reward',
            message:
              "🎉 Referral Bonus! A new friend joined using your code. You've been rewarded +30 Days Free!",
            subtext: res.latestReferredStoreName
              ? `Unlocked via ${res.latestReferredStoreName} (+${res.totalBonusDays} bonus days added to your store license).`
              : `+${res.totalBonusDays} bonus days added to your store license.`,
          });
        })
        .catch(() => {});
    };

    // Strict 3-second maximum timeout on startup profile check
    const profileTimeoutId = setTimeout(() => {
      if (!cancelled) setIsCheckingStoreProfile(false);
    }, 3000);

    // Verify Staff Invite Google Sign-In strictly against stores/{staffStoreId} (never create a trial store)
    if (
      pendingStaffInvite &&
      firebaseUser &&
      isAuthorizedCloudUser(firebaseUser) &&
      verifiedStaffStoreId !== pendingStaffInvite.storeId &&
      staffPinSession?.storeId !== pendingStaffInvite.storeId
    ) {
      const targetInviteStoreId = pendingStaffInvite.storeId;
      if (!canAttemptCloudRead()) {
        setStaffAuthError('You appear offline. Please connect to the internet to verify your staff email.');
        setIsVerifyingStaffAccess(false);
        setIsCheckingStoreProfile(false);
        return () => {
          cancelled = true;
          clearTimeout(profileTimeoutId);
        };
      }
      setIsVerifyingStaffAccess(true);
      setIsCheckingStoreProfile(true);
      setStaffAuthError(null);
      verifyWorkerEmailAccessInStore(targetInviteStoreId, firebaseUser.email)
        .then(async (res) => {
          if (cancelled) return;
          if (!res.authorized) {
            setStaffAuthError(
              res.reason ||
                `Email ${firebaseUser.email || ''} is not registered as active staff for ${pendingStaffInvite.storeName}.`
            );
            setIsVerifyingStaffAccess(false);
            setIsCheckingStoreProfile(false);
            return;
          }

          setMappedStoreIdForUid(firebaseUser.uid, targetInviteStoreId);
          setStaffInviteLockStoreId(targetInviteStoreId);
          setStaffInviteLockStoreIdState(targetInviteStoreId);
          setVerifiedStaffStoreId(targetInviteStoreId);
          setStaffAuthError(null);
          clearPendingStaffInvite();
          setPendingStaffInvite(null);
          clearStaffInviteUrlParams();

          prevTenantScopeRef.current = targetInviteStoreId;
          reloadAppStateForTenantScope(targetInviteStoreId, false);

          const sanitizedStaff = sanitizeWorkerAsCashierSessionUser(res.matchedUser || null, {
            name: firebaseUser.displayName || undefined,
            email: firebaseUser.email || undefined,
          });
          setCurrentUser(sanitizedStaff);
          safeSetJSON('retail_pos_active_user', sanitizedStaff);
          setIsTerminalLocked(false);
          if (!hasTabPermission(sanitizedStaff, 'pos')) {
            if (
              hasRole(sanitizedStaff, 'Inventory Staff') ||
              hasRole(sanitizedStaff, 'Storekeeper') ||
              hasRole(sanitizedStaff, 'Stock Ins Role') ||
              hasRole(sanitizedStaff, 'Stock Setup Role')
            ) {
              setActiveTab('inventory');
            } else if (hasRole(sanitizedStaff, 'Expenses Role')) {
              setActiveTab('expenses');
            } else {
              setActiveTab('pos');
            }
          } else {
            setActiveTab('pos');
          }

          try {
            const prof = await fetchStoreProfile(targetInviteStoreId);
            if (!cancelled && prof) {
              applyStoreProfileToWorkspace(prof);
              markFetchedThisSession(targetInviteStoreId, 'store_profile');
              markLocalCachePresent(targetInviteStoreId, 'store_profile');
            }
          } catch {}

          if (!cancelled) {
            setIsVerifyingStaffAccess(false);
            setIsCheckingStoreProfile(false);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setStaffAuthError(
            err instanceof Error
              ? err.message
              : 'Could not verify staff access for this store. Please try again.'
          );
          setIsVerifyingStaffAccess(false);
          setIsCheckingStoreProfile(false);
        });

      return () => {
        cancelled = true;
        clearTimeout(profileTimeoutId);
      };
    }

    // Client user with no locally mapped storeId yet: query Firestore strictly by ownerUid (or legacy uid) before deciding onboarding
    if (!isOwnerFirebaseUser && !nextCloudStoreId && firebaseUser && !isStaffInviteSession) {
      if (!canAttemptCloudRead()) {
        setIsCheckingStoreProfile(false);
        return () => {
          cancelled = true;
          clearTimeout(profileTimeoutId);
        };
      }
      setIsCheckingStoreProfile(true);
      fetchOwnedPrimaryStoreProfile(firebaseUser.uid)
        .then((ownedProf) => {
          if (cancelled) return;
          if (ownedProf?.id) {
            setMappedStoreIdForUid(firebaseUser.uid, ownedProf.id);
            prevTenantScopeRef.current = ownedProf.id;
            reloadAppStateForTenantScope(ownedProf.id, false, ownedProf);
            if (!ownedProf.referralCode) {
              ensureReferralCodeForStore(ownedProf)
                .then((ensured) => applyStoreProfileToWorkspace(ensured))
                .catch(() => applyStoreProfileToWorkspace(ownedProf));
            } else {
              applyStoreProfileToWorkspace(ownedProf);
            }
            setIsCheckingStoreProfile(false);
            setResolvedProfileCheckUid(firebaseUser.uid);
            runReferralReconciliation(ownedProf.id);
          } else {
            const cachedProf = safeGetJSON<StoreSubscriptionProfile | null>('rofani_pos_store_profile', null);
            const hasCachedMatch = Boolean(
              cachedProf && (!cachedProf.ownerUid || cachedProf.ownerUid === firebaseUser.uid)
            );
            if (!hasCachedMatch) {
              setStoreProfile(null);
              safeSetJSON('rofani_pos_store_profile', undefined);
            }
            setResolvedProfileCheckUid(firebaseUser.uid);
            setIsCheckingStoreProfile(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsCheckingStoreProfile(false);
            setResolvedProfileCheckUid(firebaseUser.uid);
          }
        });

      return () => {
        cancelled = true;
        clearTimeout(profileTimeoutId);
      };
    }

    if (!nextCloudStoreId || nextLocalScope === UNAUTHENTICATED_SCOPE_ID) {
      setIsCheckingStoreProfile(false);
      return () => {
        cancelled = true;
        clearTimeout(profileTimeoutId);
      };
    }

    // Only block UI for profile check when there is no cached profile and user is not the owner
    const cachedProfile = safeGetJSON<StoreSubscriptionProfile | null>('rofani_pos_store_profile', null);
    const hasMatchingCachedProfile = Boolean(
      cachedProfile &&
        cachedProfile.id === nextCloudStoreId &&
        (isStaffInviteSession || !cachedProfile.ownerUid || !firebaseUser?.uid || cachedProfile.ownerUid === firebaseUser.uid)
    );
    if (!isOwnerFirebaseUser && !hasMatchingCachedProfile && !isStaffInviteSession) {
      setIsCheckingStoreProfile(true);
    }

    // Quota / offline mode: serve cached profile immediately with 0 Firestore reads
    if (!canAttemptCloudRead()) {
      if (hasMatchingCachedProfile && cachedProfile) {
        applyStoreProfileToWorkspace(cachedProfile);
      }
      setIsCheckingStoreProfile(false);
      return () => {
        cancelled = true;
        clearTimeout(profileTimeoutId);
      };
    }

    if (hasMatchingCachedProfile && cachedProfile) {
      applyStoreProfileToWorkspace(cachedProfile);
      markLocalCachePresent(nextCloudStoreId, 'store_profile');
      setIsCheckingStoreProfile(false);
    }

    const isProfileCacheFresh =
      hasFetchedThisSession(nextCloudStoreId, 'store_profile') ||
      isStoreChannelCacheFresh('store_profile', nextCloudStoreId, TWO_HOURS_CACHE_TTL_MS);

    if (isOwnerFirebaseUser && firebaseUser) {
      if (!hasMatchingCachedProfile || !isProfileCacheFresh) {
        hydrateSyncMetaFromIDB(nextCloudStoreId)
          .then(() => {
            if (cancelled) return;
            if (
              hasMatchingCachedProfile &&
              isStoreChannelCacheFresh('store_profile', nextCloudStoreId, TWO_HOURS_CACHE_TTL_MS)
            ) {
              setIsCheckingStoreProfile(false);
              return;
            }
            return ensureOwnerPrimaryStoreProfile(firebaseUser)
              .then((prof) => {
                applyStoreProfileToWorkspace(prof);
                markFetchedThisSession(nextCloudStoreId, 'store_profile');
                markLocalCachePresent(nextCloudStoreId, 'store_profile');
                if (!cancelled) setIsCheckingStoreProfile(false);
                runReferralReconciliation(nextCloudStoreId);
              })
              .catch(() => {
                if (!cancelled) setIsCheckingStoreProfile(false);
              });
          })
          .catch(() => {
            if (!cancelled) setIsCheckingStoreProfile(false);
          });
      }
    } else if (!hasMatchingCachedProfile || !isProfileCacheFresh) {
      hydrateSyncMetaFromIDB(nextCloudStoreId)
        .then(() => {
          if (cancelled) return;
          if (
            hasMatchingCachedProfile &&
            isStoreChannelCacheFresh('store_profile', nextCloudStoreId, TWO_HOURS_CACHE_TTL_MS)
          ) {
            setIsCheckingStoreProfile(false);
            return;
          }
          // Non-blocking startup Firestore profile sync so saved store details always hydrate cleanly on reload/app update
          return fetchStoreProfile(nextCloudStoreId)
            .then((prof) => {
              if (cancelled) return;
              if (!prof && !hasMatchingCachedProfile && firebaseUser?.uid) {
                setMappedStoreIdForUid(firebaseUser.uid, null);
              }
              if (prof && !prof.referralCode) {
                ensureReferralCodeForStore(prof)
                  .then((ensured) => applyStoreProfileToWorkspace(ensured))
                  .catch(() => applyStoreProfileToWorkspace(prof));
              } else if (prof || !hasMatchingCachedProfile) {
                applyStoreProfileToWorkspace(prof);
              }
              setIsCheckingStoreProfile(false);
              if (firebaseUser?.uid) {
                setResolvedProfileCheckUid(firebaseUser.uid);
              }
              if (prof) {
                runReferralReconciliation(nextCloudStoreId);
              }
            })
            .catch(() => {
              if (!cancelled) setIsCheckingStoreProfile(false);
            });
        })
        .catch(() => {
          if (!cancelled) setIsCheckingStoreProfile(false);
        });
    } else if (!cancelled) {
      setIsCheckingStoreProfile(false);
    }

    return () => {
      cancelled = true;
      clearTimeout(profileTimeoutId);
    };
  }, [
    isClientDemoMode,
    isFirebaseAuthReady,
    hasAuthSettledFromFirebase,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    allowOfflineOwnerMode,
    isCloudQuotaExceeded,
    pendingStaffInvite?.storeId,
    staffPinSession?.storeId,
    staffInviteLockStoreId,
    verifiedStaffStoreId,
  ]);

  // Hydrate Multi-Branch Business Group branches whenever primary store or multi-branch status updates
  useEffect(() => {
    const primaryId = primaryCloudStoreId;
    if (!primaryId) return;
    let cancelled = false;

    const cached = getCachedGroupBranches(primaryId);
    if (cached.length > 0) {
      setGroupBranches(cached);
    } else if (storeProfile) {
      setGroupBranches([storeProfile]);
    }

    if (
      isCloudAuthReady &&
      !isCloudQuotaExceeded &&
      (storeProfile?.isMultiBranch || cached.length > 1) &&
      !hasFetchedThisSession(primaryId, 'business_group_branches') &&
      !isStoreChannelCacheFresh('group_branches', primaryId, TWO_HOURS_CACHE_TTL_MS)
    ) {
      fetchBusinessGroupBranches(firebaseUser?.uid || primaryId, primaryId, storeProfile)
        .then((branches) => {
          markFetchedThisSession(primaryId, 'business_group_branches');
          if (!cancelled && branches.length > 0) {
            setGroupBranches(branches);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [
    isCloudAuthReady,
    isCloudQuotaExceeded,
    firebaseUser?.uid,
    primaryCloudStoreId,
    storeProfile?.id,
    storeProfile?.isMultiBranch,
    storeProfile?.businessGroupName,
  ]);

  // One-shot branch profile check ONLY when extra branch is missing from cached groupBranches
  useEffect(() => {
    if (
      !isCloudAuthReady ||
      isCloudQuotaExceeded ||
      !effectiveCloudStoreId ||
      !primaryCloudStoreId ||
      effectiveCloudStoreId === primaryCloudStoreId
    ) {
      return;
    }
    const alreadyCached = groupBranches.some((b) => b.id === effectiveCloudStoreId);
    if (alreadyCached || hasFetchedThisSession(effectiveCloudStoreId, 'store_profile')) {
      return;
    }
    let cancelled = false;
    fetchStoreProfile(effectiveCloudStoreId)
      .then((branchProf) => {
        if (cancelled || !branchProf) return;
        setGroupBranches((prev) => {
          const next = prev.some((b) => b.id === branchProf.id)
            ? prev.map((b) => (b.id === branchProf.id ? branchProf : b))
            : [...prev, branchProf];
          saveCachedGroupBranches(primaryCloudStoreId, next);
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isCloudAuthReady, isCloudQuotaExceeded, effectiveCloudStoreId, primaryCloudStoreId, groupBranches]);

  const [syncConflicts, setSyncConflicts] = useState<SyncConflict[]>([]);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState<boolean>(false);
  const resolvedConflictFingerprintsRef = useRef<Set<string>>(
    (() => {
      try {
        const saved = safeGetJSON<string[]>(RESOLVED_CONFLICT_FPS_STORAGE_KEY, []);
        return new Set(Array.isArray(saved) ? saved : []);
      } catch {
        return new Set<string>();
      }
    })()
  );

  const enqueueSyncConflicts = (incoming: SyncConflict[], autoOpen: boolean = true) => {
    if (!incoming || incoming.length === 0) return;
    const filtered = incoming.filter((c) => !resolvedConflictFingerprintsRef.current.has(c.fingerprint));
    if (filtered.length === 0) return;

    let addedAny = false;
    setSyncConflicts((prev) => {
      const next = [...prev];
      filtered.forEach((conflict) => {
        if (!next.some((existing) => existing.fingerprint === conflict.fingerprint || existing.id === conflict.id)) {
          next.push(conflict);
          addedAny = true;
        }
      });
      return addedAny ? next : prev;
    });

    if (autoOpen) {
      setIsConflictModalOpen(true);
    }
  };

  // Daily Automatic Email Backup Modal & Status Banner
  const [showDailyEmailBackupModal, setShowDailyEmailBackupModal] = useState<boolean>(false);
  const [backupBanner, setBackupBanner] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [lowStockPushAlerts, setLowStockPushAlerts] = useState<LowStockPushAlert[]>([]);
  const [showCategoryManagerModal, setShowCategoryManagerModal] = useState<boolean>(false);
  const [showExpenseCategoryManagerModal, setShowExpenseCategoryManagerModal] = useState<boolean>(false);
  const [showWhatsAppTemplatesModal, setShowWhatsAppTemplatesModal] = useState<boolean>(false);
  const [showBulkSmsModal, setShowBulkSmsModal] = useState<boolean>(false);
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState<boolean>(() => isSoundEnabled());

  useEffect(() => {
    return subscribeToSoundPref((enabled) => {
      setSoundEffectsEnabled(enabled);
    });
  }, []);

  const handleToggleSoundEffects = () => {
    const next = !soundEffectsEnabled;
    setSoundEnabled(next);
    setSoundEffectsEnabled(next);
    if (next) {
      playButtonSound('backup');
    }
  };

  const hasHydratedProductsFromIdbRef = useRef(false);
  const hasHydratedCoreFromIdbRef = useRef(false);
  const userMutatedProductsRef = useRef(false);
  const idbHydrationInFlightRef = useRef(false);

  // Application Persistent Collections State with safe lazy initialization & strict no-seed overwrite protection
  const [products, setProductsState] = useState<Product[]>(() => {
    try {
      const deletedIds = getDeletedProductIds();
      const pendingMap = getPendingProductMap();
      const activeScope = getActiveTenantStoreId();
      const isDemoScope =
        activeScope === CLIENT_DEMO_STORE_ID ||
        activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
      const fallback = isDemoScope ? INITIAL_PRODUCTS : [];
      const saved = readTenantStorageRaw('retail_pos_products');
      const parsed = saved ? JSON.parse(saved) : fallback;
      const baseList = normalizeProductsList(Array.isArray(parsed) ? parsed : fallback);
      return mergeProductListsByTimestamp(baseList, [], deletedIds, pendingMap);
    } catch {
      const activeScope = getActiveTenantStoreId();
      const isDemoScope =
        activeScope === CLIENT_DEMO_STORE_ID ||
        activeScope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
      return isDemoScope ? normalizeProductsList(INITIAL_PRODUCTS) : [];
    }
  });

  const setProducts = (newVal: Product[] | ((prev: Product[]) => Product[])) => {
    userMutatedProductsRef.current = true;
    setProductsState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      productsRef.current = next;
      safeSetJSON('retail_pos_products', next);
      return next;
    });
  };

  // Unified Full-Collection IndexedDB & LocalStorage Hydration (never overwrites newer IDB state on load or phone sleep wake)
  const hydrateAllCollectionsFromIDB = useCallback(async (explicitScope?: string, force = false) => {
    const activeScope = explicitScope || getActiveTenantStoreId();
    if (!activeScope || activeScope === UNAUTHENTICATED_SCOPE_ID) {
      hasHydratedProductsFromIdbRef.current = true;
      hasHydratedCoreFromIdbRef.current = true;
      setIsIdbProductsHydrated(true);
      return;
    }

    if (idbHydrationInFlightRef.current && !force) return;
    idbHydrationInFlightRef.current = true;

    try {
      const [
        idbProducts,
        idbSalesPrimary,
        idbSalesSecondary,
        idbExpenses,
        idbCustomers,
        idbSuppliers,
        idbUsersPrimary,
        idbUsersSecondary,
        idbPurchaseOrders,
        idbCashTransactions,
        idbBankAccounts,
        idbRecycleBin,
        idbClosedFinancialYears,
        idbLastSnapshot,
        idbAutoBackup,
        idbRestockRecords,
        idbPurchaseReturns,
        idbCustomerDeposits,
        idbCustomerComplaints,
        idbCustomerReturns,
        idbOffers,
        idbStockAudits,
        idbStockAuditLogs,
        idbStockLogs,
        idbBadStock,
        idbOnlineOrders,
        idbStockTransfers,
        idbAttendance,
        idbWorkerLoans,
        idbFinancingFacilities,
        idbCommissionPayouts,
        idbSalaryPayouts,
        idbCategories,
        idbStores,
        idbStoreProfile,
        idbStoreSettings,
      ] = await Promise.all([
        getFromIDB(resolveTenantStorageKey('retail_pos_products', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_transactions', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('pos_store_sales', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_expenses', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_customers', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_suppliers', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_users', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('pos_store_staff_users', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_purchase_orders', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_cash_transactions', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_bank_accounts', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_recycle_bin', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_closed_fy', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('rofani_pos_last_snapshot', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('rofani_pos_auto_backup', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_restock_records', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_purchase_returns', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_customer_deposits', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_customer_complaints', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_customer_returns', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_offers', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_stock_audits', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_stock_audit_logs', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_stock_logs', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_bad_stock', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_online_orders', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_stock_transfers', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_attendance', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_worker_loans', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_financing_facilities', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_commission_payouts', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_salary_payouts', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_categories_v2', activeScope)).catch(() => null),
        getFromIDB(resolveTenantStorageKey('retail_pos_stores', activeScope)).catch(() => null),
        readStoreProfileFromIDB(
          effectiveCloudStoreId || (activeScope === OWNER_PRIMARY_STORE_ID && firebaseUser?.uid ? firebaseUser.uid : activeScope)
        ).catch(() => null),
        readStoreSettingsFromIDB(
          effectiveCloudStoreId || (activeScope === OWNER_PRIMARY_STORE_ID && firebaseUser?.uid ? firebaseUser.uid : activeScope)
        ).catch(() => null),
      ]);

      await hydrateSyncMetaFromIDB(
        effectiveCloudStoreId || (activeScope === OWNER_PRIMARY_STORE_ID && firebaseUser?.uid ? firebaseUser.uid : activeScope)
      ).catch(() => ({}));

      if (getActiveTenantStoreId() !== activeScope) return;

      const parseLocalArray = (key: string): any[] => {
        try {
          const resolvedKey = resolveTenantStorageKey(key, activeScope);
          const staged = getPendingIDBMigrationValue(resolvedKey);
          if (Array.isArray(staged)) return staged;
          const raw = readTenantStorageRaw(key, activeScope);
          if (!raw) return [];
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      };

      const rawLatestSnapshot =
        idbLastSnapshot &&
        idbAutoBackup &&
        Number(idbAutoBackup?.timestamp || 0) > Number(idbLastSnapshot?.timestamp || 0)
          ? idbAutoBackup
          : idbLastSnapshot || idbAutoBackup || null;
      const localMutationRev = getLocalMutationRevision(activeScope);
      const zeroResetAt = Number(safeGetJSON<number>('rofani_pos_zero_reset_at', 0) || 0);
      const snapshotTimestamp = Number(rawLatestSnapshot?.timestamp || 0);
      const canUseSnapshotFallback =
        Boolean(rawLatestSnapshot) &&
        snapshotTimestamp >= zeroResetAt &&
        (snapshotTimestamp >= localMutationRev || localMutationRev === 0);
      const latestSnapshot = canUseSnapshotFallback ? rawLatestSnapshot : null;

      // 1. Products (State + localStorage + primary IDB; fallback to snapshot only when both local & primary IDB are empty)
      const deletedProdIds = getDeletedProductIds();
      const pendingProdMap = getPendingProductMap();
      const localProds = normalizeProductsList(parseLocalArray('retail_pos_products'));
      const rawIdbProds =
        Array.isArray(idbProducts) && idbProducts.length > 0
          ? idbProducts
          : localProds.length === 0 && Array.isArray(latestSnapshot?.products)
          ? latestSnapshot.products
          : [];
      const normalizedIdbProds = normalizeProductsList(rawIdbProds);
      const mergedWithLocalProds = mergeLocalSnapshotsPreferringNewest<Product>(
        'product',
        productsRef.current,
        localProds,
        { deletedIds: deletedProdIds, pendingMap: pendingProdMap, preferSecondaryOnTie: false }
      );
      const finalProds = mergeLocalSnapshotsPreferringNewest<Product>(
        'product',
        mergedWithLocalProds,
        normalizedIdbProds,
        { deletedIds: deletedProdIds, pendingMap: pendingProdMap, preferSecondaryOnTie: false }
      );
      if (haveProductListsChanged(productsRef.current, finalProds)) {
        productsRef.current = finalProds;
        setProductsState(finalProds);
        safeSetJSON('retail_pos_products', finalProds);
      }
      if (finalProds.length > 0) {
        const hydrationCloudScope =
          effectiveCloudStoreId ||
          (activeScope === OWNER_PRIMARY_STORE_ID && firebaseUser?.uid ? firebaseUser.uid : activeScope);
        if (hydrationCloudScope && hydrationCloudScope !== '__unauthenticated__') {
          markLocalCachePresent(hydrationCloudScope, 'products');
          if (!getLastCatalogSync(hydrationCloudScope)) {
            const seedProdCursor =
              computeMaxUpdatedAtIso(finalProds as any[]) ||
              new Date(Date.now() - 2 * 60 * 1000).toISOString();
            recordLastCatalogSync(hydrationCloudScope, seedProdCursor);
          }
        }
      }

      // 2. Transactions / Sales
      const pendingSalesMap = getPendingRecordMap<Transaction>('sale');
      const localSales = normalizeTransactionsList([
        ...parseLocalArray('retail_pos_transactions'),
        ...parseLocalArray('pos_store_sales'),
      ]);
      const primaryIdbSales = [
        ...(Array.isArray(idbSalesPrimary) ? idbSalesPrimary : []),
        ...(Array.isArray(idbSalesSecondary) ? idbSalesSecondary : []),
      ];
      const idbSalesCandidates =
        primaryIdbSales.length > 0
          ? primaryIdbSales
          : localSales.length === 0
          ? [
              ...(Array.isArray(latestSnapshot?.sales) ? latestSnapshot.sales : []),
              ...(Array.isArray(latestSnapshot?.transactions) ? latestSnapshot.transactions : []),
            ]
          : [];
      const normalizedIdbSales = normalizeTransactionsList(idbSalesCandidates);
      const mergedLocalSales = mergeLocalSnapshotsPreferringNewest<Transaction>(
        'transaction',
        transactionsRef.current,
        localSales,
        { pendingMap: pendingSalesMap, preferSecondaryOnTie: false }
      );
      const finalSales = mergeLocalSnapshotsPreferringNewest<Transaction>(
        'transaction',
        mergedLocalSales,
        normalizedIdbSales,
        { pendingMap: pendingSalesMap, preferSecondaryOnTie: false }
      );
      finalSales.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const archivedCheckedSales = checkAndRunRollingSalesArchive(finalSales);
      if (haveTransactionListsChanged(transactionsRef.current, archivedCheckedSales)) {
        transactionsRef.current = archivedCheckedSales;
        setTransactionsState(archivedCheckedSales);
        safeSetJSON('retail_pos_transactions', archivedCheckedSales);
        safeSetJSON('pos_store_sales', archivedCheckedSales);
      }

      // 3. Expenses
      const pendingExpMap = getPendingRecordMap<Expense>('expense');
      const localExpenses = normalizeExpensesList(parseLocalArray('retail_pos_expenses'));
      const rawIdbExpenses =
        Array.isArray(idbExpenses) && idbExpenses.length > 0
          ? idbExpenses
          : localExpenses.length === 0 && Array.isArray(latestSnapshot?.expenses)
          ? latestSnapshot.expenses
          : [];
      const normalizedIdbExpenses = normalizeExpensesList(rawIdbExpenses);
      const mergedLocalExp = mergeLocalSnapshotsPreferringNewest<Expense>(
        'expense',
        expensesRef.current,
        localExpenses,
        { pendingMap: pendingExpMap, preferSecondaryOnTie: false }
      );
      const finalExpenses = mergeLocalSnapshotsPreferringNewest<Expense>(
        'expense',
        mergedLocalExp,
        normalizedIdbExpenses,
        { pendingMap: pendingExpMap, preferSecondaryOnTie: false }
      );
      finalExpenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (haveIdTimestampListsChanged(expensesRef.current, finalExpenses)) {
        expensesRef.current = finalExpenses;
        setExpensesState(finalExpenses);
        safeSetJSON('retail_pos_expenses', finalExpenses);
      }

      // 4. Customers (check primary activeScope IDB, then alias scopes so cached contacts survive scope switches)
      const aliasContactScopes = resolveLocalStorageScopesForCloud(
        effectiveCloudStoreId || activeScope
      ).filter((s) => s && s !== activeScope);
      let resolvedIdbCustomers: Customer[] = Array.isArray(idbCustomers)
        ? (idbCustomers as Customer[])
        : [];
      if (resolvedIdbCustomers.length === 0 && aliasContactScopes.length > 0) {
        for (const aliasScope of aliasContactScopes) {
          try {
            const alt = (await getFromIDB(
              resolveTenantStorageKey('retail_pos_customers', aliasScope)
            )) as Customer[] | null;
            if (Array.isArray(alt) && alt.length > 0) {
              resolvedIdbCustomers = alt;
              break;
            }
          } catch {}
        }
      }
      const pendingCustMap = getPendingRecordMap<Customer>('customer');
      const localCustomers = parseLocalArray('retail_pos_customers') as Customer[];
      const rawIdbCustomers =
        resolvedIdbCustomers.length > 0
          ? resolvedIdbCustomers
          : localCustomers.length === 0 && Array.isArray(latestSnapshot?.customers)
          ? latestSnapshot.customers
          : [];
      const mergedLocalCust = mergeLocalSnapshotsPreferringNewest<Customer>(
        'customer',
        customersRef.current,
        localCustomers,
        { pendingMap: pendingCustMap, preferSecondaryOnTie: false }
      );
      const finalCustomers = mergeLocalSnapshotsPreferringNewest<Customer>(
        'customer',
        mergedLocalCust,
        rawIdbCustomers as Customer[],
        { pendingMap: pendingCustMap, preferSecondaryOnTie: false }
      );
      if (finalCustomers.length > 0 && haveIdTimestampListsChanged(customersRef.current, finalCustomers)) {
        customersRef.current = finalCustomers;
        setCustomersState(finalCustomers);
        safeSetJSON('retail_pos_customers', finalCustomers);
      }
      if (
        finalCustomers.length > 0 &&
        (!Array.isArray(idbCustomers) || idbCustomers.length === 0)
      ) {
        saveToIDB(resolveTenantStorageKey('retail_pos_customers', activeScope), finalCustomers).catch(() => {});
      }

      // 5. Suppliers (check primary activeScope IDB, then alias scopes so cached suppliers survive scope switches)
      let resolvedIdbSuppliers: Supplier[] = Array.isArray(idbSuppliers)
        ? (idbSuppliers as Supplier[])
        : [];
      if (resolvedIdbSuppliers.length === 0 && aliasContactScopes.length > 0) {
        for (const aliasScope of aliasContactScopes) {
          try {
            const alt = (await getFromIDB(
              resolveTenantStorageKey('retail_pos_suppliers', aliasScope)
            )) as Supplier[] | null;
            if (Array.isArray(alt) && alt.length > 0) {
              resolvedIdbSuppliers = alt;
              break;
            }
          } catch {}
        }
      }
      const deletedSupplierIds: Set<string> = new Set(
        safeGetJSON<string[]>('retail_pos_deleted_suppliers', [])
      );
      const pendingSuppMap = getPendingRecordMap<Supplier>('supplier');
      const localSuppliers = parseLocalArray('retail_pos_suppliers') as Supplier[];
      const rawIdbSuppliers =
        resolvedIdbSuppliers.length > 0
          ? resolvedIdbSuppliers
          : localSuppliers.length === 0 && Array.isArray(latestSnapshot?.suppliers)
          ? latestSnapshot.suppliers
          : [];
      const mergedLocalSupp = mergeLocalSnapshotsPreferringNewest<Supplier>(
        'supplier',
        suppliersRef.current,
        localSuppliers,
        { deletedIds: deletedSupplierIds, pendingMap: pendingSuppMap, preferSecondaryOnTie: false }
      );
      const finalSuppliers = mergeLocalSnapshotsPreferringNewest<Supplier>(
        'supplier',
        mergedLocalSupp,
        rawIdbSuppliers as Supplier[],
        { deletedIds: deletedSupplierIds, pendingMap: pendingSuppMap, preferSecondaryOnTie: false }
      );
      if (finalSuppliers.length > 0 && haveIdTimestampListsChanged(suppliersRef.current, finalSuppliers)) {
        suppliersRef.current = finalSuppliers;
        setSuppliersState(finalSuppliers);
        safeSetJSON('retail_pos_suppliers', finalSuppliers);
      }
      if (
        finalSuppliers.length > 0 &&
        (!Array.isArray(idbSuppliers) || idbSuppliers.length === 0)
      ) {
        saveToIDB(resolveTenantStorageKey('retail_pos_suppliers', activeScope), finalSuppliers).catch(() => {});
      }

      // 6. Staff / Users
      const pendingUserMap = getPendingRecordMap<User>('user');
      const localUsers = normalizeUsersList([
        ...parseLocalArray('retail_pos_users'),
        ...parseLocalArray('pos_store_staff_users'),
      ]);
      const primaryIdbUsers = [
        ...(Array.isArray(idbUsersPrimary) ? idbUsersPrimary : []),
        ...(Array.isArray(idbUsersSecondary) ? idbUsersSecondary : []),
      ];
      const idbUserCandidates =
        primaryIdbUsers.length > 0
          ? primaryIdbUsers
          : localUsers.length === 0
          ? [
              ...(Array.isArray(latestSnapshot?.staff) ? latestSnapshot.staff : []),
              ...(Array.isArray(latestSnapshot?.allUsers) ? latestSnapshot.allUsers : []),
            ]
          : [];
      const normalizedIdbUsers = normalizeUsersList(idbUserCandidates);
      const mergedLocalUsers = mergeLocalSnapshotsPreferringNewest<User>(
        'user',
        allUsersRef.current,
        localUsers,
        { pendingMap: pendingUserMap, preferSecondaryOnTie: false }
      );
      const finalUsers = mergeLocalSnapshotsPreferringNewest<User>(
        'user',
        mergedLocalUsers,
        normalizedIdbUsers,
        { pendingMap: pendingUserMap, preferSecondaryOnTie: false }
      );
      if (haveUserListsChanged(allUsersRef.current, finalUsers)) {
        allUsersRef.current = finalUsers;
        setAllUsersState(finalUsers);
        safeSetJSON('retail_pos_users', finalUsers);
        safeSetJSON('pos_store_staff_users', finalUsers);
      }

      // 7. Purchase Orders
      const localOrders = parseLocalArray('retail_pos_purchase_orders') as PurchaseOrder[];
      const rawIdbOrders = Array.isArray(idbPurchaseOrders) ? (idbPurchaseOrders as PurchaseOrder[]) : [];
      const mergedLocalPO = mergeLocalSnapshotsPreferringNewest<PurchaseOrder>(
        'expense',
        purchaseOrdersRef.current,
        localOrders,
        { preferSecondaryOnTie: false }
      );
      const finalPOs = mergeLocalSnapshotsPreferringNewest<PurchaseOrder>(
        'expense',
        mergedLocalPO,
        rawIdbOrders,
        { preferSecondaryOnTie: false }
      );
      if (haveIdTimestampListsChanged(purchaseOrdersRef.current, finalPOs)) {
        purchaseOrdersRef.current = finalPOs;
        setPurchaseOrdersState(finalPOs);
        safeSetJSON('retail_pos_purchase_orders', finalPOs);
      }

      // 8. Cash Transactions (Cash In-Hand / Cashbook)
      const pendingCashMap = getPendingRecordMap<CashTransaction>('cash_transaction');
      const localCash = parseLocalArray('retail_pos_cash_transactions') as CashTransaction[];
      const rawIdbCash = Array.isArray(idbCashTransactions) ? (idbCashTransactions as CashTransaction[]) : [];
      const mergedLocalCash = mergeLocalSnapshotsPreferringNewest<CashTransaction>(
        'expense',
        cashTransactionsRef.current,
        localCash,
        { pendingMap: pendingCashMap, preferSecondaryOnTie: false }
      );
      const finalCash = mergeLocalSnapshotsPreferringNewest<CashTransaction>(
        'expense',
        mergedLocalCash,
        rawIdbCash,
        { pendingMap: pendingCashMap, preferSecondaryOnTie: false }
      );
      finalCash.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (haveIdTimestampListsChanged(cashTransactionsRef.current, finalCash)) {
        cashTransactionsRef.current = finalCash;
        setCashTransactions(finalCash);
        safeSetJSON('retail_pos_cash_transactions', finalCash);
      }

      // 9. Bank Accounts
      const pendingBankMap = getPendingRecordMap<BankAccount>('bank_account');
      const localBanks = parseLocalArray('retail_pos_bank_accounts') as BankAccount[];
      const rawIdbBanks = Array.isArray(idbBankAccounts) ? (idbBankAccounts as BankAccount[]) : [];
      const mergedLocalBanks = mergeLocalSnapshotsPreferringNewest<BankAccount>(
        'expense',
        bankAccountsRef.current,
        localBanks,
        { pendingMap: pendingBankMap, preferSecondaryOnTie: false }
      );
      const finalBanks = mergeLocalSnapshotsPreferringNewest<BankAccount>(
        'expense',
        mergedLocalBanks,
        rawIdbBanks,
        { pendingMap: pendingBankMap, preferSecondaryOnTie: false }
      );
      if (haveIdTimestampListsChanged(bankAccountsRef.current, finalBanks)) {
        bankAccountsRef.current = finalBanks;
        setBankAccounts(finalBanks);
        safeSetJSON('retail_pos_bank_accounts', finalBanks);
      }

      // 10. Recycle Bin (30-Day Soft Delete Archive)
      const nowHydrateMs = Date.now();
      const filterValidBin = (arr: RecycleBinEntry[]) =>
        arr.filter((e) => {
          if (!e?.id) return false;
          const expMs = Date.parse(e.expiresAt || '');
          return !Number.isFinite(expMs) || expMs > nowHydrateMs;
        });
      const localBin = filterValidBin(parseLocalArray('retail_pos_recycle_bin') as RecycleBinEntry[]);
      const rawIdbBin = filterValidBin(
        Array.isArray(idbRecycleBin) ? (idbRecycleBin as RecycleBinEntry[]) : []
      );
      const mergedBin = mergeLocalSnapshotsPreferringNewest<RecycleBinEntry>(
        'expense',
        filterValidBin(recycleBinRef.current),
        localBin,
        { preferSecondaryOnTie: false }
      );
      const finalBin = filterValidBin(
        mergeLocalSnapshotsPreferringNewest<RecycleBinEntry>(
          'expense',
          mergedBin,
          rawIdbBin,
          { preferSecondaryOnTie: false }
        )
      );
      if (haveIdTimestampListsChanged(recycleBinRef.current, finalBin)) {
        recycleBinRef.current = finalBin;
        setRecycleBin(finalBin);
        safeSetJSON('retail_pos_recycle_bin', finalBin);
      }

      // 11. Closed Financial Years
      const localFy = parseLocalArray('retail_pos_closed_fy') as ClosedFinancialYear[];
      const rawIdbFy = Array.isArray(idbClosedFinancialYears)
        ? (idbClosedFinancialYears as ClosedFinancialYear[])
        : [];
      const mergedFy = mergeLocalSnapshotsPreferringNewest<ClosedFinancialYear>(
        'expense',
        closedFinancialYearsRef.current,
        localFy,
        { preferSecondaryOnTie: false }
      );
      const finalFy = mergeLocalSnapshotsPreferringNewest<ClosedFinancialYear>(
        'expense',
        mergedFy,
        rawIdbFy,
        { preferSecondaryOnTie: false }
      );
      if (haveIdTimestampListsChanged(closedFinancialYearsRef.current, finalFy)) {
        closedFinancialYearsRef.current = finalFy;
        setClosedFinancialYears(finalFy);
        safeSetJSON('retail_pos_closed_fy', finalFy);
      }

      // 12. Secondary collections hydrated seamlessly when offloaded to IndexedDB
      const hydrateSecondaryArray = <T extends { id?: string }>(
        idbList: unknown,
        setter: React.Dispatch<React.SetStateAction<T[]>>
      ) => {
        if (!Array.isArray(idbList) || idbList.length === 0) return;
        setter((prev) => {
          if (prev.length === 0) return idbList as T[];
          const seen = new Set(prev.map((x) => x?.id).filter(Boolean));
          const extra = (idbList as T[]).filter((x) => !x?.id || !seen.has(x.id));
          return extra.length > 0 ? [...prev, ...extra] : prev;
        });
      };

      hydrateSecondaryArray(idbRestockRecords, setRestockRecords);
      hydrateSecondaryArray(idbPurchaseReturns, setPurchaseReturnsState);
      hydrateSecondaryArray(idbCustomerDeposits, setCustomerDeposits);
      hydrateSecondaryArray(idbCustomerComplaints, setCustomerComplaints);
      hydrateSecondaryArray(idbCustomerReturns, setCustomerReturns);
      hydrateSecondaryArray(idbOffers, setOffers);
      hydrateSecondaryArray(idbStockAudits, setStockAudits);
      hydrateSecondaryArray(idbStockAuditLogs, setStockAuditLogs);
      hydrateSecondaryArray(idbStockLogs, setStockLogs);
      hydrateSecondaryArray(idbBadStock, setBadStockRecords);
      hydrateSecondaryArray(idbOnlineOrders, setOnlineOrders);
      hydrateSecondaryArray(idbStockTransfers, setStockTransfers);
      hydrateSecondaryArray(idbAttendance, setAttendanceRecords);
      hydrateSecondaryArray(idbWorkerLoans, setWorkerLoans);
      hydrateSecondaryArray(idbFinancingFacilities, setFinancingFacilities);
      hydrateSecondaryArray(idbCommissionPayouts, setCommissionPayouts);
      hydrateSecondaryArray(idbSalaryPayouts, setSalaryPayouts);
      hydrateSecondaryArray(idbCategories, setCategories);

      // 13. Hydrate Store Settings & Store Profile from IndexedDB (repair cleared localStorage across app updates)
      const currentProf = storeProfileRef.current;
      const resolvedHydrateId =
        currentProf?.id ||
        effectiveCloudStoreId ||
        (activeScope === OWNER_PRIMARY_STORE_ID && firebaseUser?.uid ? firebaseUser.uid : activeScope);
      const idbProfileCandidate = idbStoreProfile as StoreSubscriptionProfile | null;
      const mergedBaseProfile =
        currentProf && idbProfileCandidate && currentProf.id === idbProfileCandidate.id
          ? mergeStoreProfilesNonEmpty(currentProf, idbProfileCandidate)
          : idbProfileCandidate || currentProf;
      const hydratedStoreSettings = await hydrateUnifiedStoreSettingsFromIDB(
        resolvedHydrateId,
        mergedBaseProfile,
        storesRef.current[0]
      );
      const resolvedCombinedSettings = idbStoreSettings
        ? mergeStoreSettingsNonEmpty(idbStoreSettings, hydratedStoreSettings)
        : hydratedStoreSettings;
      if (mergedBaseProfile || resolvedCombinedSettings) {
        saveUnifiedStoreSettingsLocal(resolvedHydrateId, resolvedCombinedSettings);
      }
      if (mergedBaseProfile) {
        const nextResolvedTill =
          resolvedCombinedSettings.paybillTillNumber ||
          resolvedCombinedSettings.tillNumber ||
          resolvedCombinedSettings.mpesaTill ||
          mergedBaseProfile.mpesaShortcode ||
          '';
        const nextResolvedAddr =
          resolvedCombinedSettings.address ||
          resolvedCombinedSettings.location ||
          mergedBaseProfile.locationPin?.address ||
          mergedBaseProfile.branchAddress ||
          '';
        const updatedProf: StoreSubscriptionProfile = {
          ...mergedBaseProfile,
          ...(resolvedCombinedSettings.storeName ? { storeName: resolvedCombinedSettings.storeName } : {}),
          ...(resolvedCombinedSettings.phone ? { phone: resolvedCombinedSettings.phone } : {}),
          ...(resolvedCombinedSettings.kraPin ? { kraPin: resolvedCombinedSettings.kraPin } : {}),
          ...(nextResolvedTill
            ? {
                mpesaShortcode: nextResolvedTill,
                tillNumber: nextResolvedTill,
                mpesaTill: nextResolvedTill,
              }
            : {}),
          ...(nextResolvedAddr
            ? {
                branchAddress: nextResolvedAddr,
                address: nextResolvedAddr,
                location: nextResolvedAddr,
              }
            : {}),
          ...(resolvedCombinedSettings.city ? { branchCity: resolvedCombinedSettings.city } : {}),
          ...(resolvedCombinedSettings.businessType
            ? { businessType: resolvedCombinedSettings.businessType }
            : {}),
          ...(resolvedCombinedSettings.businessTypes?.length
            ? { businessTypes: resolvedCombinedSettings.businessTypes }
            : {}),
          ...(resolvedCombinedSettings.customBusinessLines?.length
            ? { customBusinessLines: resolvedCombinedSettings.customBusinessLines }
            : {}),
          locationPin: {
            ...(mergedBaseProfile.locationPin || {}),
            address: nextResolvedAddr,
            city:
              resolvedCombinedSettings.city ||
              mergedBaseProfile.locationPin?.city ||
              mergedBaseProfile.branchCity ||
              '',
            country:
              resolvedCombinedSettings.country ||
              mergedBaseProfile.locationPin?.country ||
              'Kenya',
            landmarkNote:
              resolvedCombinedSettings.landmarkNote ||
              mergedBaseProfile.locationPin?.landmarkNote,
            latitude:
              resolvedCombinedSettings.latitude !== undefined
                ? resolvedCombinedSettings.latitude
                : mergedBaseProfile.locationPin?.latitude ?? null,
            longitude:
              resolvedCombinedSettings.longitude !== undefined
                ? resolvedCombinedSettings.longitude
                : mergedBaseProfile.locationPin?.longitude ?? null,
            googleMapsUrl:
              resolvedCombinedSettings.googleMapsUrl ||
              mergedBaseProfile.locationPin?.googleMapsUrl,
          },
          storeSettings: resolvedCombinedSettings,
        };
        setStoreProfile(updatedProf);
        safeSetJSON('rofani_pos_store_profile', updatedProf);
      }

      // Hydrate store location array from IDB & merged settings without wiping non-empty fields
      const idbStoreList = Array.isArray(idbStores) ? (idbStores as StoreLocation[]) : [];
      if (idbStoreList.length > 0 || resolvedCombinedSettings.storeName || resolvedCombinedSettings.phone || resolvedCombinedSettings.address) {
        setStores((prev) => {
          const baseList = prev.length > 0 ? prev : idbStoreList;
          if (baseList.length === 0) return prev;
          return baseList.map((s, idx) => {
            const idbMatch = idbStoreList.find((x) => x.id === s.id) || (idx === 0 ? idbStoreList[0] : undefined);
            const isMain = idx === 0 || s.id === 'store-main';
            return {
              ...s,
              name:
                (isMain && resolvedCombinedSettings.storeName) ||
                s.name ||
                idbMatch?.name ||
                'Rofani POS',
              phone:
                (isMain && resolvedCombinedSettings.phone) ||
                s.phone ||
                idbMatch?.phone ||
                '',
              address:
                (isMain && (resolvedCombinedSettings.address || resolvedCombinedSettings.location)) ||
                s.address ||
                idbMatch?.address ||
                '',
              city:
                (isMain && resolvedCombinedSettings.city) ||
                s.city ||
                idbMatch?.city ||
                '',
              country:
                (isMain && resolvedCombinedSettings.country) ||
                s.country ||
                idbMatch?.country ||
                'Kenya',
              landmarkNote:
                (isMain && resolvedCombinedSettings.landmarkNote) ||
                s.landmarkNote ||
                idbMatch?.landmarkNote,
              latitude:
                isMain && resolvedCombinedSettings.latitude !== undefined && resolvedCombinedSettings.latitude !== null
                  ? resolvedCombinedSettings.latitude
                  : s.latitude ?? idbMatch?.latitude ?? null,
              longitude:
                isMain && resolvedCombinedSettings.longitude !== undefined && resolvedCombinedSettings.longitude !== null
                  ? resolvedCombinedSettings.longitude
                  : s.longitude ?? idbMatch?.longitude ?? null,
              googleMapsUrl:
                (isMain && resolvedCombinedSettings.googleMapsUrl) ||
                s.googleMapsUrl ||
                idbMatch?.googleMapsUrl,
              whatsappPhone:
                (isMain && resolvedCombinedSettings.whatsappPhone) ||
                s.whatsappPhone ||
                idbMatch?.whatsappPhone,
            };
          });
        });
      }
    } catch (err) {
      console.warn('[Sleep Mode Recovery] IDB hydration notice:', err);
    } finally {
      idbHydrationInFlightRef.current = false;
      hasHydratedProductsFromIdbRef.current = true;
      hasHydratedCoreFromIdbRef.current = true;
      setIsIdbProductsHydrated(true);
      try {
        const [idbAuditLogs, idbScanLogs] = await Promise.all([
          getFromIDB(resolveTenantStorageKey('retail_pos_sensitive_action_logs', activeScope)).catch(() => null),
          getFromIDB(resolveTenantStorageKey('retail_pos_barcode_scan_logs', activeScope)).catch(() => null),
        ]);
        if (Array.isArray(idbAuditLogs) && idbAuditLogs.length > 0) {
          setAuditLogs((prev) => (prev.length === 0 ? (idbAuditLogs as SensitiveActionLog[]) : prev));
        }
        if (Array.isArray(idbScanLogs) && idbScanLogs.length > 0) {
          setScanLogs((prev) => (prev.length === 0 ? (idbScanLogs as BarcodeScanLog[]) : prev));
        }
      } catch {}
      try {
        const lsStats = getLocalStorageUsageStats();
        if (lsStats.totalBytes > 512 * 1024 || lsStats.isCritical) {
          void offloadHeavyLocalStorageToIDB({ forceAllCollections: false });
        }
      } catch {}
    }
  }, []);

  useEffect(() => {
    let lastWakeCheckAt = 0;

    hydrateAllCollectionsFromIDB(undefined, true);

    // Chrome/iOS/Android Sleep, BFCache & Resume event listeners
    const handleWakeFromSleep = (ev?: Event) => {
      const isPageShowPersisted = ev?.type === 'pageshow' && Boolean((ev as PageTransitionEvent).persisted);
      const isResumeEvent = ev?.type === 'resume';
      const now = Date.now();
      if (!isPageShowPersisted && !isResumeEvent && now - lastWakeCheckAt < 2000) return;
      if (ev?.type === 'visibilitychange' && document.visibilityState !== 'visible') return;
      lastWakeCheckAt = now;
      hydrateAllCollectionsFromIDB(undefined, isPageShowPersisted || isResumeEvent);
    };

    document.addEventListener('visibilitychange', handleWakeFromSleep);
    window.addEventListener('focus', handleWakeFromSleep);
    window.addEventListener('pageshow', handleWakeFromSleep);
    document.addEventListener('resume', handleWakeFromSleep);

    return () => {
      document.removeEventListener('visibilitychange', handleWakeFromSleep);
      window.removeEventListener('focus', handleWakeFromSleep);
      window.removeEventListener('pageshow', handleWakeFromSleep);
      document.removeEventListener('resume', handleWakeFromSleep);
    };
  }, [hydrateAllCollectionsFromIDB]);

  // Automatically restore and hydrate high-resolution product photos from persistent IndexedDB
  useEffect(() => {
    let isMounted = true;
    getAllProductImagesFromIndexedDB()
      .then((imageMap) => {
        if (!isMounted || !imageMap || Object.keys(imageMap).length === 0) return;

        setProductsState((currentProducts) => {
          let hasNewImages = false;
          const merged = currentProducts.map((p) => {
            const storedImage = imageMap[p.id];
            if (isValidPersistentImageUrl(storedImage) && !isValidPersistentImageUrl(p.imageUrl)) {
              hasNewImages = true;
              return { ...p, imageUrl: storedImage };
            }
            return p;
          });
          if (hasNewImages) {
            productsRef.current = merged;
            return merged;
          }
          return currentProducts;
        });
      })
      .catch((err) => {
        console.warn('Could not hydrate images from IndexedDB:', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const [categories, setCategories] = useState(() =>
    safeGetJSON(
      'retail_pos_categories_v2',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_CATEGORIES : []
    )
  );

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_categories_v2', categories);
  }, [categories, isClientDemoMode]);

  // Auto-sync products' categories & subcategories into master categories state (skips user-deleted ones)
  useEffect(() => {
    if (!products || products.length === 0) return;
    const deletedCats: string[] = safeGetJSON('retail_pos_deleted_categories', []);
    const deletedSubs: string[] = safeGetJSON('retail_pos_deleted_subcategories', []);

    setCategories((prevCategories: any[]) => {
      let updated = [...(prevCategories || [])];
      let hasChanges = false;

      products.forEach((p) => {
        const catName = p.category ? p.category.trim() : '';
        const subName = p.subcategory ? p.subcategory.trim() : '';
        if (!catName) return;
        if (deletedCats.includes(catName.toLowerCase())) return;

        const catIndex = updated.findIndex(
          (c) => c.name.toLowerCase() === catName.toLowerCase()
        );

        if (catIndex === -1) {
          const subKey = `${catName.toLowerCase()}:::${subName.toLowerCase()}`;
          const isSubDeleted = subName ? deletedSubs.includes(subKey) : false;
          updated.push({
            id: `cat-auto-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            name: catName,
            subcategories: subName && !isSubDeleted ? [subName] : ['General'],
          });
          hasChanges = true;
        } else {
          if (subName && subName !== 'General') {
            const subKey = `${catName.toLowerCase()}:::${subName.toLowerCase()}`;
            if (deletedSubs.includes(subKey)) return;

            const existingCat = updated[catIndex];
            const subs: string[] = existingCat.subcategories || ['General'];
            const hasSub = subs.some((s) => s.toLowerCase() === subName.toLowerCase());
            if (!hasSub) {
              updated[catIndex] = {
                ...existingCat,
                subcategories: [...subs, subName],
              };
              hasChanges = true;
            }
          }
        }
      });

      return hasChanges ? updated : prevCategories;
    });
  }, [products]);

  // Category & Subcategory Management Handlers
  const handleAddCategory = (name: string, initialSubs: string[] = ['General']) => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    const normNew = normalizeMatchText(trimmed);
    if (!normNew) return;

    // Unmark from deleted categories if re-added
    const deletedCats: string[] = safeGetJSON('retail_pos_deleted_categories', []);
    if (deletedCats.some((c) => normalizeMatchText(c) === normNew)) {
      safeSetJSON(
        'retail_pos_deleted_categories',
        deletedCats.filter((c) => normalizeMatchText(c) !== normNew)
      );
    }

    setCategories((prev: any[]) => {
      const exists = prev.some((c) => normalizeMatchText(c.name) === normNew);
      if (exists) return prev;
      const newCat = {
        id: `cat-${Date.now()}`,
        name: trimmed,
        subcategories: initialSubs && initialSubs.length > 0 ? initialSubs : ['General'],
      };
      const updated = [...prev, newCat];
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });
  };

  const handleEditCategory = (oldName: string, newName: string) => {
    const normOld = normalizeMatchText(oldName);
    const trimmedNew = newName.trim().replace(/\s+/g, ' ');
    const normNew = normalizeMatchText(trimmedNew);
    if (!normNew || normOld === normNew) return;

    // Block renaming into an already existing category
    if (categories.some((c) => normalizeMatchText(c.name) === normNew && normalizeMatchText(c.name) !== normOld)) {
      return;
    }

    // Update categories state
    setCategories((prev: any[]) => {
      if (prev.some((c) => normalizeMatchText(c.name) === normNew && normalizeMatchText(c.name) !== normOld)) {
        return prev;
      }
      const updated = prev.map((c) => {
        if (normalizeMatchText(c.name) === normOld) {
          return { ...c, name: trimmedNew };
        }
        return c;
      });
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });

    // Cascade rename to all products
    const affected: Product[] = [];
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (p.category && normalizeMatchText(p.category) === normOld) {
          const nextProd = { ...p, category: trimmedNew, updatedAt: new Date().toISOString() };
          affected.push(nextProd);
          return nextProd;
        }
        return p;
      });
      safeSetJSON('retail_pos_products', updated);
      return updated;
    });
    if (affected.length > 0) {
      if (canAutoSyncCloud()) {
        batchSaveProductsToCloud(affected).catch(() => {});
      } else {
        affected.forEach((p) =>
          addPendingSyncItem({
            type: 'product',
            description: `Category Rename: ${p.name}`,
            data: p,
          })
        );
      }
    }
  };

  const handleDeleteCategory = (categoryName: string, reassignToCategory: string = 'General') => {
    const targetName = categoryName.trim().toLowerCase();
    const reassignName = reassignToCategory.trim() || 'General';

    // Track as deleted so auto-sync never resurrects it, and ensure reassign target isn't blocked
    const deletedCats: string[] = safeGetJSON('retail_pos_deleted_categories', []);
    const nextDeleted = deletedCats.filter((c) => c !== reassignName.toLowerCase());
    if (!nextDeleted.includes(targetName)) {
      nextDeleted.push(targetName);
    }
    safeSetJSON('retail_pos_deleted_categories', nextDeleted);

    // Remove from categories state
    setCategories((prev: any[]) => {
      const updated = prev.filter((c) => c.name.trim().toLowerCase() !== targetName);
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });

    // Reassign all products belonging to this category
    const affected: Product[] = [];
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (p.category && p.category.trim().toLowerCase() === targetName) {
          const nextProd = { ...p, category: reassignName, updatedAt: new Date().toISOString() };
          affected.push(nextProd);
          return nextProd;
        }
        return p;
      });
      safeSetJSON('retail_pos_products', updated);
      return updated;
    });
    if (affected.length > 0) {
      if (canAutoSyncCloud()) {
        batchSaveProductsToCloud(affected).catch(() => {});
      } else {
        affected.forEach((p) =>
          addPendingSyncItem({
            type: 'product',
            description: `Category Reassign: ${p.name}`,
            data: p,
          })
        );
      }
    }
  };

  const handleAddSubcategory = (categoryName: string, subName: string) => {
    const normCat = normalizeMatchText(categoryName);
    const trimmedSub = subName.trim().replace(/\s+/g, ' ');
    const normSub = normalizeMatchText(trimmedSub);
    if (!normCat || !normSub) return;

    const subKey = `${normCat}:::${normSub}`;
    const deletedSubs: string[] = safeGetJSON('retail_pos_deleted_subcategories', []);
    if (deletedSubs.includes(subKey)) {
      safeSetJSON(
        'retail_pos_deleted_subcategories',
        deletedSubs.filter((k) => k !== subKey)
      );
    }

    setCategories((prev: any[]) => {
      const updated = prev.map((c) => {
        if (normalizeMatchText(c.name) === normCat) {
          const subs = c.subcategories || ['General'];
          if (subs.some((s: string) => normalizeMatchText(s) === normSub)) {
            return c;
          }
          return { ...c, subcategories: [...subs, trimmedSub] };
        }
        return c;
      });
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });
  };

  const handleEditSubcategory = (categoryName: string, oldSubName: string, newSubName: string) => {
    const normCat = normalizeMatchText(categoryName);
    const normOld = normalizeMatchText(oldSubName);
    const trimmedNew = newSubName.trim().replace(/\s+/g, ' ');
    const normNew = normalizeMatchText(trimmedNew);
    if (!normCat || !normNew || normOld === normNew) return;

    const targetCatObj = categories.find((c) => normalizeMatchText(c.name) === normCat);
    if (
      targetCatObj &&
      (targetCatObj.subcategories || []).some(
        (s: string) => normalizeMatchText(s) === normNew && normalizeMatchText(s) !== normOld
      )
    ) {
      return;
    }

    setCategories((prev: any[]) => {
      const updated = prev.map((c) => {
        if (normalizeMatchText(c.name) === normCat) {
          const subs = c.subcategories || [];
          if (subs.some((s: string) => normalizeMatchText(s) === normNew && normalizeMatchText(s) !== normOld)) {
            return c;
          }
          return {
            ...c,
            subcategories: subs.map((s: string) =>
              normalizeMatchText(s) === normOld ? trimmedNew : s
            ),
          };
        }
        return c;
      });
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });

    // Cascade rename to all products
    const affected: Product[] = [];
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (
          p.category &&
          normalizeMatchText(p.category) === normCat &&
          p.subcategory &&
          normalizeMatchText(p.subcategory) === normOld
        ) {
          const nextProd = { ...p, subcategory: trimmedNew, updatedAt: new Date().toISOString() };
          affected.push(nextProd);
          return nextProd;
        }
        return p;
      });
      safeSetJSON('retail_pos_products', updated);
      return updated;
    });
    if (affected.length > 0) {
      if (canAutoSyncCloud()) {
        batchSaveProductsToCloud(affected).catch(() => {});
      } else {
        affected.forEach((p) =>
          addPendingSyncItem({
            type: 'product',
            description: `Subcategory Rename: ${p.name}`,
            data: p,
          })
        );
      }
    }
  };

  const handleDeleteSubcategory = (
    categoryName: string,
    subName: string,
    reassignToSub: string = 'General'
  ) => {
    const trimmedCat = categoryName.trim();
    const trimmedSub = subName.trim();
    const subKey = `${trimmedCat.toLowerCase()}:::${trimmedSub.toLowerCase()}`;

    // Mark as deleted so auto-sync never resurrects it
    const deletedSubs: string[] = safeGetJSON('retail_pos_deleted_subcategories', []);
    if (!deletedSubs.includes(subKey)) {
      safeSetJSON('retail_pos_deleted_subcategories', [...deletedSubs, subKey]);
    }

    setCategories((prev: any[]) => {
      const updated = prev.map((c) => {
        if (c.name.toLowerCase() === trimmedCat.toLowerCase()) {
          const subs = (c.subcategories || []).filter(
            (s: string) => s.toLowerCase() !== trimmedSub.toLowerCase()
          );
          return { ...c, subcategories: subs.length > 0 ? subs : ['General'] };
        }
        return c;
      });
      safeSetJSON('retail_pos_categories_v2', updated);
      return updated;
    });

    // Reassign products with this subcategory
    const affected: Product[] = [];
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (
          p.category &&
          p.category.trim().toLowerCase() === trimmedCat.toLowerCase() &&
          p.subcategory &&
          p.subcategory.trim().toLowerCase() === trimmedSub.toLowerCase()
        ) {
          const nextProd = { ...p, subcategory: reassignToSub, updatedAt: new Date().toISOString() };
          affected.push(nextProd);
          return nextProd;
        }
        return p;
      });
      safeSetJSON('retail_pos_products', updated);
      return updated;
    });
    if (affected.length > 0) {
      if (canAutoSyncCloud()) {
        batchSaveProductsToCloud(affected).catch(() => {});
      } else {
        affected.forEach((p) =>
          addPendingSyncItem({
            type: 'product',
            description: `Subcategory Reassign: ${p.name}`,
            data: p,
          })
        );
      }
    }
  };

  const [customers, setCustomersState] = useState<Customer[]>(() => {
    const scope = getActiveTenantStoreId();
    scrubSeededDemoFinancialsForLiveScope(scope);
    const isDemoScope = isClientDemoScope(scope);
    return safeGetJSON('retail_pos_customers', isDemoScope ? INITIAL_CUSTOMERS : []);
  });

  const setCustomers = (newVal: Customer[] | ((prev: Customer[]) => Customer[])) => {
    setCustomersState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      customersRef.current = next;
      if (next.length > 0) {
        safeSetJSON('retail_pos_customers', next);
        saveToIDB(resolveTenantStorageKey('retail_pos_customers'), next).catch(() => {});
      }
      return next;
    });
  };

  const [customerDeposits, setCustomerDeposits] = useState<CustomerDepositRecord[]>(() =>
    safeGetJSON<CustomerDepositRecord[]>('retail_pos_customer_deposits', [])
  );
  const [customerComplaints, setCustomerComplaints] = useState<CustomerComplaint[]>(() =>
    safeGetJSON<CustomerComplaint[]>('retail_pos_customer_complaints', [])
  );
  const [customerReturns, setCustomerReturns] = useState<CustomerReturnRecord[]>(() =>
    safeGetJSON<CustomerReturnRecord[]>('retail_pos_customer_returns', [])
  );

  const [suppliers, setSuppliersState] = useState<Supplier[]>(() => {
    const scope = getActiveTenantStoreId();
    const isDemoScope =
      scope === CLIENT_DEMO_STORE_ID || scope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    return safeGetJSON('retail_pos_suppliers', isDemoScope ? INITIAL_SUPPLIERS : []);
  });

  const setSuppliers = (newVal: Supplier[] | ((prev: Supplier[]) => Supplier[])) => {
    setSuppliersState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      suppliersRef.current = next;
      if (next.length > 0) {
        safeSetJSON('retail_pos_suppliers', next);
        saveToIDB(resolveTenantStorageKey('retail_pos_suppliers'), next).catch(() => {});
      }
      return next;
    });
  };

  const [expenses, setExpensesState] = useState<Expense[]>(() => {
    const scope = getActiveTenantStoreId();
    const isDemoScope =
      scope === CLIENT_DEMO_STORE_ID || scope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const fallback = isDemoScope ? INITIAL_EXPENSES : [];
    try {
      const saved = readTenantStorageRaw('retail_pos_expenses');
      return normalizeExpensesList(saved ? JSON.parse(saved) : fallback);
    } catch {
      return normalizeExpensesList(fallback);
    }
  });

  const setExpenses = (newVal: Expense[] | ((prev: Expense[]) => Expense[])) => {
    setExpensesState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      expensesRef.current = next;
      safeSetJSON('retail_pos_expenses', next);
      return next;
    });
  };

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() =>
    safeGetJSON(
      'retail_pos_attendance',
      getActiveTenantStoreId() === CLIENT_DEMO_STORE_ID ||
        getActiveTenantStoreId().startsWith(`${CLIENT_DEMO_STORE_ID}_br_`)
        ? INITIAL_ATTENDANCE
        : []
    )
  );

  const [transactions, setTransactionsState] = useState<Transaction[]>(() => {
    const scope = getActiveTenantStoreId();
    const isDemoScope =
      scope === CLIENT_DEMO_STORE_ID || scope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const fallback = isDemoScope ? INITIAL_TRANSACTIONS : [];
    try {
      const primary = readTenantStorageRaw('retail_pos_transactions');
      const secondary = readTenantStorageRaw('pos_store_sales');
      const primaryParsed = primary ? JSON.parse(primary) : [];
      const secondaryParsed = secondary ? JSON.parse(secondary) : [];
      const combined = [...(Array.isArray(primaryParsed) ? primaryParsed : [])];
      if (Array.isArray(secondaryParsed)) {
        secondaryParsed.forEach((t: any) => {
          if (t && !combined.some((item) => item?.id === t.id)) {
            combined.push(t);
          }
        });
      }
      if (combined.length === 0) {
        return normalizeTransactionsList(fallback);
      }
      const normalized = normalizeTransactionsList(combined);
      normalized.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      return checkAndRunRollingSalesArchive(normalized);
    } catch {
      return normalizeTransactionsList(fallback);
    }
  });

  const setTransactions = (newVal: Transaction[] | ((prev: Transaction[]) => Transaction[])) => {
    setTransactionsState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      const archivedChecked = checkAndRunRollingSalesArchive(next);
      transactionsRef.current = archivedChecked;
      safeSetJSON('retail_pos_transactions', archivedChecked);
      safeSetJSON('pos_store_sales', archivedChecked);
      return archivedChecked;
    });
  };

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;
  const transactionsRef = useRef<Transaction[]>(transactions);
  transactionsRef.current = transactions;
  const customersRef = useRef<Customer[]>(customers);
  customersRef.current = customers;
  const suppliersRef = useRef<Supplier[]>(suppliers);
  suppliersRef.current = suppliers;
  const expensesRef = useRef<Expense[]>(expenses);
  expensesRef.current = expenses;
  const allUsersRef = useRef<User[]>(allUsers);
  allUsersRef.current = allUsers;

  const flushPendingLocalStateToStorage = useCallback(() => {
    try {
      const scope = getActiveTenantStoreId();
      if (!scope || scope === UNAUTHENTICATED_SCOPE_ID) return;
      safeSetJSON('retail_pos_products', productsRef.current);
      safeSetJSON('retail_pos_transactions', transactionsRef.current);
      safeSetJSON('pos_store_sales', transactionsRef.current);
      safeSetJSON('retail_pos_expenses', expensesRef.current);
      if (customersRef.current.length > 0) {
        safeSetJSON('retail_pos_customers', customersRef.current);
      }
      if (suppliersRef.current.length > 0) {
        safeSetJSON('retail_pos_suppliers', suppliersRef.current);
      }
      safeSetJSON('retail_pos_users', allUsersRef.current);
      safeSetJSON('pos_store_staff_users', allUsersRef.current);
      safeSetJSON('retail_pos_bank_accounts', bankAccountsRef.current);
      safeSetJSON('retail_pos_recycle_bin', recycleBinRef.current);
      safeSetJSON('retail_pos_closed_fy', closedFinancialYearsRef.current);
    } catch {
      // Never block refresh if quota is tight
    }
  }, []);

  const {
    updateAvailable,
    latestVersion,
    dismissed: updateBannerDismissed,
    isRefreshing: isAppRefreshing,
    autoUpdating,
    pendingQueueCount,
    isBusy: isAppUpdateBusy,
    dismissUpdate,
    triggerSafeRefresh,
  } = useAppUpdate({ onBeforeReload: flushPendingLocalStateToStorage });

  // Post-Sleep / Focus Rehydration is unified in hydrateAllCollectionsFromIDB above (with visibilitychange, focus, pageshow, resume).

  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>(() =>
    safeGetJSON(
      'retail_pos_cash_transactions',
      getActiveTenantStoreId() === CLIENT_DEMO_STORE_ID ||
        getActiveTenantStoreId().startsWith(`${CLIENT_DEMO_STORE_ID}_br_`)
        ? INITIAL_CASH_TRANSACTIONS
        : []
    )
  );

  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>(() =>
    safeGetJSON('retail_pos_bank_accounts', [])
  );

  const [recycleBin, setRecycleBin] = useState<RecycleBinEntry[]>(() => {
    const nowMs = Date.now();
    return safeGetJSON<RecycleBinEntry[]>('retail_pos_recycle_bin', []).filter((entry) => {
      if (!entry?.id) return false;
      const expMs = Date.parse(entry.expiresAt || '');
      return !Number.isFinite(expMs) || expMs > nowMs;
    });
  });

  const [closedFinancialYears, setClosedFinancialYears] = useState<ClosedFinancialYear[]>(() =>
    safeGetJSON<ClosedFinancialYear[]>('retail_pos_closed_fy', [])
  );

  const [restockRecords, setRestockRecords] = useState<RestockRecord[]>(() =>
    safeGetJSON(
      'retail_pos_restock_records',
      getActiveTenantStoreId() === CLIENT_DEMO_STORE_ID ||
        getActiveTenantStoreId().startsWith(`${CLIENT_DEMO_STORE_ID}_br_`)
        ? INITIAL_RESTOCK_RECORDS
        : []
    )
  );

  const [purchaseOrders, setPurchaseOrdersState] = useState<PurchaseOrder[]>(() => {
    const scope = getActiveTenantStoreId();
    const isDemoScope =
      scope === CLIENT_DEMO_STORE_ID || scope.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`);
    const fallback = isDemoScope ? INITIAL_PURCHASE_ORDERS : [];
    try {
      const saved = readTenantStorageRaw('retail_pos_purchase_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Error loading purchases:', e);
    }
    return fallback;
  });

  const setPurchaseOrders = (newVal: PurchaseOrder[] | ((prev: PurchaseOrder[]) => PurchaseOrder[])) => {
    setPurchaseOrdersState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      purchaseOrdersRef.current = next;
      safeSetJSON('retail_pos_purchase_orders', next);
      return next;
    });
  };

  const [purchaseReturns, setPurchaseReturnsState] = useState<PurchaseReturnRecord[]>(() => {
    try {
      const saved = readTenantStorageRaw('retail_pos_purchase_returns');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const setPurchaseReturns = (
    newVal: PurchaseReturnRecord[] | ((prev: PurchaseReturnRecord[]) => PurchaseReturnRecord[])
  ) => {
    setPurchaseReturnsState((prev) => {
      const next = typeof newVal === 'function' ? newVal(prev) : newVal;
      safeSetJSON('retail_pos_purchase_returns', next);
      return next;
    });
  };

  const [commissionPayouts, setCommissionPayouts] = useState<StaffCommissionPayout[]>(() =>
    safeGetJSON(
      'retail_pos_commission_payouts',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_COMMISSION_PAYOUTS : []
    )
  );

  const [salaryPayouts, setSalaryPayouts] = useState<WorkerSalaryPayout[]>(() =>
    safeGetJSON<WorkerSalaryPayout[]>('retail_pos_salary_payouts', [])
  );

  const [workerLoans, setWorkerLoans] = useState<WorkerLoan[]>(() =>
    safeGetJSON(
      'retail_pos_worker_loans',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_WORKER_LOANS : []
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_worker_loans', workerLoans);
  }, [workerLoans]);

  const [financingFacilities, setFinancingFacilities] = useState<FinancingFacility[]>(() =>
    safeGetJSON(
      'retail_pos_financing_facilities',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_FINANCING_FACILITIES : []
    )
  );

  useEffect(() => {
    safeSetJSON('retail_pos_financing_facilities', financingFacilities);
  }, [financingFacilities]);

  // Store Location scoped to active tenant
  const [stores, setStores] = useState<StoreLocation[]>(() => {
    const scope = getActiveTenantStoreId();
    const isOwnerScope = scope === OWNER_PRIMARY_STORE_ID;
    const saved = safeGetJSON<StoreLocation[] | null>('retail_pos_stores', null);
    const savedSettings = loadUnifiedStoreSettings(scope, null);
    if (!saved || !Array.isArray(saved) || saved.length === 0) {
      if (scope === UNAUTHENTICATED_SCOPE_ID) return [];
      if (isClientDemoScope(scope)) return INITIAL_STORES;
      return [
        {
          id: 'store-main',
          name: savedSettings.storeName || (isOwnerScope ? 'Rofani POS' : 'My Store'),
          code: 'MAIN-01',
          city: savedSettings.city || '',
          address: savedSettings.address || '',
          country: savedSettings.country || 'Kenya',
          landmarkNote: savedSettings.landmarkNote,
          latitude: savedSettings.latitude ?? null,
          longitude: savedSettings.longitude ?? null,
          googleMapsUrl: savedSettings.googleMapsUrl,
          phone: savedSettings.phone || '',
          whatsappPhone: savedSettings.whatsappPhone || savedSettings.phone || '',
          isMainBranch: true,
          active: true,
        },
      ];
    }
    const hydrateMainEntry = (entry: StoreLocation): StoreLocation => {
      const lower = (entry.name || '').trim().toLowerCase();
      const normalizedEntryName =
        lower.includes('flagship') || entry.name === 'Main Store' || isLegacyRofaniStoreBrand(entry.name)
          ? 'Rofani POS'
          : entry.name;
      return {
        ...entry,
        name: savedSettings.storeName || normalizedEntryName,
        phone: savedSettings.phone || entry.phone,
        address: savedSettings.address || entry.address,
        city: savedSettings.city || entry.city,
        country: savedSettings.country || entry.country,
        landmarkNote: savedSettings.landmarkNote ?? entry.landmarkNote,
        latitude: savedSettings.latitude !== undefined ? savedSettings.latitude : entry.latitude,
        longitude: savedSettings.longitude !== undefined ? savedSettings.longitude : entry.longitude,
        googleMapsUrl: savedSettings.googleMapsUrl ?? entry.googleMapsUrl,
        whatsappPhone: savedSettings.whatsappPhone || entry.whatsappPhone,
      };
    };

    if (!isOwnerScope) {
      return saved.map((s, idx) => (idx === 0 || s.id === 'store-main' ? hydrateMainEntry(s) : s));
    }
    const hasLegacyBranches = saved.some(
      (s) => s.id === 'store-westlands' || s.id === 'store-mombasa' || s.name.toLowerCase().includes('flagship')
    );
    if (hasLegacyBranches) {
      const main = saved.find((s) => s.id === 'store-main') || INITIAL_STORES[0];
      const singleStore: StoreLocation = hydrateMainEntry({
        ...main,
        id: 'store-main',
        name: savedSettings.storeName || 'Rofani POS',
        isMainBranch: true,
        active: true,
      });
      safeSetJSON('retail_pos_stores', [singleStore]);
      return [singleStore];
    }
    return saved.map((s, idx) => (idx === 0 || s.id === 'store-main' ? hydrateMainEntry(s) : s));
  });

  const [activeStoreId, setActiveStoreId] = useState<string>(() => {
    try {
      const saved = safeGetJSON<string>('retail_pos_active_store_id', 'store-main');
      return saved && saved !== 'all' ? saved : 'store-main';
    } catch {
      return 'store-main';
    }
  });

  const displayedStoreName =
    (activeBranchStoreId && activeBranchProfile?.storeName) ||
    stores.find((s) => s.id === activeStoreId)?.name ||
    storeProfile?.storeName ||
    'Rofani POS';

  const [offers, setOffers] = useState<OfferDeal[]>(() =>
    safeGetJSON(
      'retail_pos_offers',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_OFFERS : []
    )
  );
  const [stockAudits, setStockAudits] = useState<StockCountAudit[]>(() =>
    safeGetJSON<StockCountAudit[]>('retail_pos_stock_audits', [])
  );
  const [stockAuditLogs, setStockAuditLogs] = useState<StockAuditLog[]>(() =>
    safeGetJSON<StockAuditLog[]>('retail_pos_stock_audit_logs', [])
  );
  const [stockLogs, setStockLogs] = useState<StockLogEntry[]>(() =>
    safeGetJSON<StockLogEntry[]>('retail_pos_stock_logs', [])
  );
  const [badStockRecords, setBadStockRecords] = useState<BadStockRecord[]>(() =>
    safeGetJSON<BadStockRecord[]>('retail_pos_bad_stock', [])
  );

  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>(() =>
    safeGetJSON(
      'retail_pos_online_orders',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_ONLINE_ORDERS : []
    )
  );

  const [stockTransfers, setStockTransfers] = useState<StockTransferRecord[]>(() =>
    safeGetJSON(
      'retail_pos_stock_transfers',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_STOCK_TRANSFERS : []
    )
  );

  const [openZeroResetSignal, setOpenZeroResetSignal] = useState(0);
  const [openStorageAnalyzerSignal, setOpenStorageAnalyzerSignal] = useState(0);
  const [showDrawerCalculatorModal, setShowDrawerCalculatorModal] = useState(false);
  const [showStoreManagerModal, setShowStoreManagerModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_store_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_store_modal', showStoreManagerModal);
  }, [showStoreManagerModal]);

  const [showStockAlertModal, setShowStockAlertModal] = useState<boolean>(false);

  const [showAiAssistantModal, setShowAiAssistantModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_ai_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_ai_modal', showAiAssistantModal);
  }, [showAiAssistantModal]);

  // New Sale global trigger counter
  const [newSaleTrigger, setNewSaleTrigger] = useState(0);
  const [isMobileSearchActive, setIsMobileSearchActive] = useState(false);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isEditableKeyboardOpen, setIsEditableKeyboardOpen] = useState(false);
  const [mobileCartSummary, setMobileCartSummary] = useState<MobileCartSummary>({
    itemCount: 0,
    subtotal: 0,
    discountTotal: 0,
    grandTotal: 0,
    hasCartItems: false,
  });
  const [externalScanTrigger, setExternalScanTrigger] = useState(0);
  const [externalAiScanTrigger, setExternalAiScanTrigger] = useState(0);
  const [externalManualBarcodeRequest, setExternalManualBarcodeRequest] = useState<{
    code: string;
    nonce: number;
  } | null>(null);
  const [externalQuickDiscountRequest, setExternalQuickDiscountRequest] = useState<{
    mode: 'fixed' | 'percentage';
    value: number;
    nonce: number;
  } | null>(null);
  const [externalClearDiscountTrigger, setExternalClearDiscountTrigger] = useState(0);

  // Auto-hide mobile floating Quick Tools bar whenever phone soft keyboard is active
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isEditableTarget = (el: EventTarget | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.closest('[data-quick-tools-container="true"]')) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const type = (el as HTMLInputElement).type || 'text';
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type);
      }
      return el.isContentEditable;
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (isEditableTarget(e.target)) {
        setIsEditableKeyboardOpen(true);
      }
    };

    const handleFocusOut = () => {
      setTimeout(() => {
        const activeEl = document.activeElement;
        setIsEditableKeyboardOpen(isEditableTarget(activeEl));
      }, 60);
    };

    const baseViewportHeight = window.innerHeight;
    const handleViewportResize = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement && activeEl.closest('[data-quick-tools-container="true"]')) {
        return;
      }
      const heightDrop = baseViewportHeight - vv.height;
      if (heightDrop > 160 && isEditableTarget(activeEl)) {
        setIsEditableKeyboardOpen(true);
      } else if (heightDrop <= 100 && !isEditableTarget(activeEl)) {
        setIsEditableKeyboardOpen(false);
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    window.visualViewport?.addEventListener('resize', handleViewportResize);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener('resize', handleViewportResize);
    };
  }, []);

  const handleGlobalNewSale = () => {
    setActiveTab('pos');
    setIsMobileMenuOpen(false);
    setNewSaleTrigger((prev) => prev + 1);
  };

  const handleMobileMakeSaleBarClick = () => {
    if (activeTab !== 'pos') {
      setActiveTab('pos');
      setIsMobileMenuOpen(false);
    } else {
      handleGlobalNewSale();
    }
  };

  const handleMobileOpenBarcodeScanner = () => {
    setActiveTab('pos');
    setIsMobileMenuOpen(false);
    setExternalScanTrigger((prev) => prev + 1);
  };

  const handleMobileOpenAiScanner = () => {
    setActiveTab('pos');
    setIsMobileMenuOpen(false);
    setExternalAiScanTrigger((prev) => prev + 1);
  };

  const handleMobileManualBarcode = (code: string) => {
    setActiveTab('pos');
    setIsMobileMenuOpen(false);
    setExternalManualBarcodeRequest({ code, nonce: Date.now() });
  };

  const handleMobileApplyQuickDiscount = (payload: { mode: 'fixed' | 'percentage'; value: number }) => {
    setActiveTab('pos');
    setIsMobileMenuOpen(false);
    setExternalQuickDiscountRequest({ ...payload, nonce: Date.now() });
  };

  const handleMobileClearQuickDiscount = () => {
    setExternalClearDiscountTrigger((prev) => prev + 1);
  };

  const shouldHideMobileQuickTools =
    isMobileSearchActive ||
    isEditableKeyboardOpen ||
    activeTab === 'menu' ||
    activeTab === 'inventory' ||
    activeTab === 'settings' ||
    activeTab === 'cashinhand' ||
    activeTab === 'bankaccounts' ||
    (activeTab === 'pos' && isMobileCartOpen);

  // Close mobile drawer whenever active tab changes & reset POS search/cart sheet flags
  useEffect(() => {
    setIsMobileMenuOpen(false);
    if (activeTab !== 'pos') {
      setIsMobileSearchActive(false);
      setIsMobileCartOpen(false);
    }
  }, [activeTab]);

  // Selected product for Restock & Sales History audit modal
  const [selectedHistoryProduct, setSelectedHistoryProduct] = useState<Product | null>(() =>
    safeGetJSON<Product | null>('retail_pos_history_product', null, (val) => Boolean(val && val.id))
  );
  useEffect(() => {
    safeSetJSON('retail_pos_history_product', selectedHistoryProduct);
  }, [selectedHistoryProduct]);

  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_show_history_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_show_history_modal', showHistoryModal);
  }, [showHistoryModal]);

  const resetTransientSubViewsAndModals = useCallback((options?: { goHome?: boolean }) => {
    workspaceErrorActiveRef.current = false;
    setIsMobileMenuOpen(false);
    setShowCloudSyncModal(false);
    setShowPlansModal(false);
    setPlansTargetBranch(null);
    setShowSuperAdminModal(false);
    setShowSuggestFeatureModal(false);
    setShowMultiBranchModal(false);
    setIsConflictModalOpen(false);
    setShowDailyEmailBackupModal(false);
    setShowCategoryManagerModal(false);
    setShowExpenseCategoryManagerModal(false);
    setShowWhatsAppTemplatesModal(false);
    setShowBulkSmsModal(false);
    setShowDrawerCalculatorModal(false);
    setShowStoreManagerModal(false);
    setShowStockAlertModal(false);
    setShowAiAssistantModal(false);
    setIsMobileCartOpen(false);
    setIsMobileSearchActive(false);
    setShowHistoryModal(false);
    setSelectedHistoryProduct(null);
    setAuditUrlProduct(null);
    setRoleAuthRequest(null);
    setShowStaffModal(false);
    setShowInstallModal(false);
    setShowPrintBarcodesModal(false);
    setShowShopQrModal(false);
    setShowBusinessCardModal(false);
    setShow9PmSummaryModal(false);
    setShowRoleSwitcher(false);
    setShowDesktopBranchMenu(false);
    setShowMobileHeaderBranchMenu(false);
    setInventoryLowStockOnly(false);
    setReportsNavIntent(null);
    setPurchasingNavIntent(null);
    setContactsNavIntent(null);
    setCashbookNavIntent(null);
    setInventoryNavIntent(null);

    const persistedModalFlags = [
      'retail_pos_inv_show_restock_modal',
      'retail_pos_inv_show_scan_history_modal',
      'retail_pos_inv_show_sheet_import',
      'retail_pos_inv_show_image_studio',
      'retail_pos_inv_show_modal',
      'retail_pos_inv_editing_product',
      'retail_pos_cash_show_cash_in',
      'retail_pos_cash_show_cash_out',
      'retail_pos_expenses_show_modal',
      'retail_pos_attendance_show_clock_modal',
      'retail_pos_worker_loans_show_issue',
      'retail_pos_loans_show_add_modal',
      'retail_pos_denom_slip_modal',
      'retail_pos_float_tool_open',
      'retail_pos_store_mgr_show_add',
      'retail_pos_store_mgr_show_transfer',
      'retail_pos_show_staff_modal',
      'retail_pos_show_cloud_sync_modal',
      'retail_pos_show_print_modal',
      'retail_pos_show_store_modal',
      'retail_pos_show_ai_modal',
      'retail_pos_show_history_modal',
      'retail_pos_history_product',
      'retail_pos_online_show_checkout',
    ];
    persistedModalFlags.forEach((key) => {
      try {
        safeRemove(key);
      } catch {}
    });

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const storageKey = localStorage.key(i);
          if (!storageKey) continue;
          if (storageKey.includes('retail_pos_online_show_checkout')) {
            localStorage.removeItem(storageKey);
          } else if (storageKey.includes('retail_pos_active_sale_draft')) {
            try {
              const rawDraft = localStorage.getItem(storageKey);
              if (rawDraft) {
                const parsedDraft = JSON.parse(rawDraft);
                if (
                  parsedDraft &&
                  typeof parsedDraft === 'object' &&
                  (parsedDraft.showCheckoutModal ||
                    parsedDraft.showQuickAddItemModal ||
                    parsedDraft.showAddCustomerModal)
                ) {
                  localStorage.setItem(
                    storageKey,
                    JSON.stringify({
                      ...parsedDraft,
                      showCheckoutModal: false,
                      showQuickAddItemModal: false,
                      showAddCustomerModal: false,
                    })
                  );
                }
              }
            } catch {}
          }
        }
      }
    } catch {}

    setWorkspaceRecoveryNonce((n) => n + 1);
    if (options?.goHome) {
      viewHistoryRef.current = [];
      setViewHistory([]);
      activeTabRef.current = 'pos';
      setRawActiveTab('pos');
    }
  }, []);

  resetTransientSubViewsAndModalsRef.current = resetTransientSubViewsAndModals;

  // Store Manager Dedicated Item Audit Mini-Page state (from QR code scan or direct audit trigger)
  const [auditUrlProduct, setAuditUrlProduct] = useState<Product | null>(null);

  // Listen for ?itemAudit=<productId> in URL (e.g., when scanned by the store manager)
  useEffect(() => {
    const handleUrlAudit = () => {
      try {
        if (typeof window === 'undefined' || !window.location.search.includes('itemAudit=')) return;
        const searchParams = new URLSearchParams(window.location.search);
        const auditId = searchParams.get('itemAudit');
        const list = productsRef.current;
        if (auditId && list.length > 0) {
          const match = list.find(
            (p) =>
              p.id === auditId ||
              (p.sku || '').toLowerCase() === auditId.toLowerCase() ||
              p.barcode === auditId
          );
          if (match) {
            setAuditUrlProduct(match);
          }
        }
      } catch (err) {
        console.warn('Error reading itemAudit URL param:', err);
      }
    };

    handleUrlAudit();
    window.addEventListener('popstate', handleUrlAudit);
    return () => window.removeEventListener('popstate', handleUrlAudit);
  }, [products.length]);

  // Save changes to LocalStorage + IndexedDB
  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    if (stores.length === 0) return;
    safeSetJSON('retail_pos_stores', stores);
    const activeScope = getActiveTenantStoreId();
    if (activeScope && activeScope !== UNAUTHENTICATED_SCOPE_ID) {
      void saveToIDB(resolveTenantStorageKey('retail_pos_stores', activeScope), stores);
    }
  }, [stores, isClientDemoMode]);

  useEffect(() => {
    safeSetJSON('retail_pos_active_store_id', activeStoreId);
  }, [activeStoreId]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_offers', offers);
  }, [offers, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_stock_audits', stockAudits);
  }, [stockAudits, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_stock_audit_logs', stockAuditLogs);
  }, [stockAuditLogs, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_stock_logs', stockLogs);
  }, [stockLogs, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_bad_stock', badStockRecords);
  }, [badStockRecords, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_online_orders', onlineOrders);
  }, [onlineOrders, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_stock_transfers', stockTransfers);
  }, [stockTransfers, isClientDemoMode]);

  const cashTransactionsRef = useRef<CashTransaction[]>(cashTransactions);
  cashTransactionsRef.current = cashTransactions;
  const bankAccountsRef = useRef<BankAccount[]>(bankAccounts);
  bankAccountsRef.current = bankAccounts;
  const recycleBinRef = useRef<RecycleBinEntry[]>(recycleBin);
  recycleBinRef.current = recycleBin;
  const closedFinancialYearsRef = useRef<ClosedFinancialYear[]>(closedFinancialYears);
  closedFinancialYearsRef.current = closedFinancialYears;
  const offersRef = useRef<OfferDeal[]>(offers);
  offersRef.current = offers;
  const stockAuditsRef = useRef<StockCountAudit[]>(stockAudits);
  stockAuditsRef.current = stockAudits;
  const badStockRecordsRef = useRef<BadStockRecord[]>(badStockRecords);
  badStockRecordsRef.current = badStockRecords;
  const purchaseOrdersRef = useRef<PurchaseOrder[]>(purchaseOrders);
  purchaseOrdersRef.current = purchaseOrders;
  const purchaseReturnsRef = useRef<PurchaseReturnRecord[]>(purchaseReturns);
  purchaseReturnsRef.current = purchaseReturns;
  const storesRef = useRef<StoreLocation[]>(stores);
  storesRef.current = stores;
  const activeStoreIdRef = useRef<string>(activeStoreId);
  activeStoreIdRef.current = activeStoreId;
  activeTabRef.current = activeTab;
  const storeProfileRef = useRef<StoreSubscriptionProfile | null>(storeProfile);
  storeProfileRef.current = storeProfile;
  const securitySettingsRef = useRef({ requirePinOnStartup, masterPin, ownerRecoveryEmail });
  securitySettingsRef.current = { requirePinOnStartup, masterPin, ownerRecoveryEmail };

  // Save changes to LocalStorage & IndexedDB only after initial IDB hydration or user mutation
  useEffect(() => {
    if (!hasHydratedProductsFromIdbRef.current && !userMutatedProductsRef.current) {
      return;
    }
    safeSetJSON('retail_pos_products', products);
  }, [products]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_commission_payouts', commissionPayouts);
  }, [commissionPayouts, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_salary_payouts', salaryPayouts);
  }, [salaryPayouts, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_restock_records', restockRecords);
  }, [restockRecords, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    if (customers.length === 0) return;
    safeSetJSON('retail_pos_customers', customers);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_customers'), customers).catch(() => {});
    }
  }, [customers, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_customer_deposits', customerDeposits);
  }, [customerDeposits, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_customer_complaints', customerComplaints);
  }, [customerComplaints, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_customer_returns', customerReturns);
  }, [customerReturns, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_expenses', expenses);
  }, [expenses, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_attendance', attendanceRecords);
  }, [attendanceRecords, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_transactions', transactions);
  }, [transactions, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    if (suppliers.length === 0) return;
    safeSetJSON('retail_pos_suppliers', suppliers);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_suppliers'), suppliers).catch(() => {});
    }
  }, [suppliers, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_cash_transactions', cashTransactions);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_cash_transactions'), cashTransactions).catch(() => {});
    }
  }, [cashTransactions, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_bank_accounts', bankAccounts);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_bank_accounts'), bankAccounts).catch(() => {});
    }
  }, [bankAccounts, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_recycle_bin', recycleBin);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_recycle_bin'), recycleBin).catch(() => {});
    }
  }, [recycleBin, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_closed_fy', closedFinancialYears);
    if (!isClientDemoMode) {
      saveToIDB(resolveTenantStorageKey('retail_pos_closed_fy'), closedFinancialYears).catch(() => {});
    }
  }, [closedFinancialYears, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_users', allUsers);
  }, [allUsers, isClientDemoMode]);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_active_user', currentUser);
  }, [currentUser, isClientDemoMode]);

  const saveSnapshotToStorage = useCallback(() => {
    try {
      if (!hasHydratedCoreFromIdbRef.current) return;
      const currentProducts = productsRef.current;
      const currentSales = transactionsRef.current;
      const currentCustomers = customersRef.current;
      const currentSuppliers = suppliersRef.current;
      const currentExpenses = expensesRef.current;
      const currentUsers = allUsersRef.current;
      const sec = securitySettingsRef.current;
      const totalItems =
        currentProducts.length +
        currentSales.length +
        currentCustomers.length +
        currentExpenses.length +
        currentUsers.length;
      if (totalItems === 0) return;

      const backupPayload = {
        timestamp: Date.now(),
        sales: currentSales,
        staff: currentUsers,
        products: currentProducts,
        expenses: currentExpenses,
        customers: currentCustomers,
        suppliers: currentSuppliers,
        settings: {
          activeStoreId: activeStoreIdRef.current,
          requirePinOnStartup: sec.requirePinOnStartup,
          masterPin: sec.masterPin,
          ownerRecoveryEmail: sec.ownerRecoveryEmail,
        },
      };
      protectLargestBackup(
        currentProducts,
        currentSales,
        currentCustomers,
        currentSuppliers,
        currentExpenses,
        currentUsers
      );
      try {
        saveToIDB(resolveTenantStorageKey('rofani_pos_auto_backup'), backupPayload);
        saveToIDB(resolveTenantStorageKey('rofani_pos_last_snapshot'), backupPayload);
      } catch {}
    } catch (err) {
      console.warn('Could not save auto-backup snapshot:', err);
    }
  }, []);

  // Keep IDB snapshots continuously up to date after mutations so aggressive OS sleep never reverts to stale snapshots
  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current) return;
    const timer = setTimeout(() => {
      saveSnapshotToStorage();
    }, 2500);
    return () => clearTimeout(timer);
  }, [products, transactions, customers, suppliers, expenses, allUsers, saveSnapshotToStorage]);

  // Automatic Background Snapshot Backup (saves local state ONLY when hidden; never syncs cloud queue on wake)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        try {
          safeSetJSON('retail_pos_active_tab', activeTabRef.current);
          if (hasHydratedCoreFromIdbRef.current) {
            safeSetJSON('retail_pos_products', productsRef.current);
            safeSetJSON('retail_pos_transactions', transactionsRef.current);
            safeSetJSON('pos_store_sales', transactionsRef.current);
            if (customersRef.current.length > 0) {
              safeSetJSON('retail_pos_customers', customersRef.current);
            }
            if (suppliersRef.current.length > 0) {
              safeSetJSON('retail_pos_suppliers', suppliersRef.current);
            }
            safeSetJSON('retail_pos_expenses', expensesRef.current);
            safeSetJSON('retail_pos_users', allUsersRef.current);
            safeSetJSON('pos_store_staff_users', allUsersRef.current);
          }
        } catch {}
        saveSnapshotToStorage();
      }
    };

    window.addEventListener('beforeunload', saveSnapshotToStorage);
    window.addEventListener('pagehide', saveSnapshotToStorage);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', saveSnapshotToStorage);
      window.removeEventListener('pagehide', saveSnapshotToStorage);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [saveSnapshotToStorage]);

  // Local delta cursor initialization without firing eager Firestore startup queries (all 799 products & derived alerts load straight from IndexedDB)
  useEffect(() => {
    const activeUid = isOwnerAccount ? (effectiveCloudStoreId || firebaseUser?.uid) : effectiveCloudStoreId;
    if (!activeUid || !isIdbProductsHydrated) return;

    if (productsRef.current.length > 0) {
      markLocalCachePresent(activeUid, 'products');
      if (!getDeltaCursor(activeUid, 'products')) {
        const maxIso = computeMaxUpdatedAtIso(productsRef.current) || new Date().toISOString();
        recordDeltaCursor(activeUid, 'products', maxIso);
        recordLastCatalogSync(activeUid, maxIso);
      }
      if (!isStoreChannelCacheFresh('products', activeUid, CATALOG_DELTA_CACHE_TTL_MS)) {
        markCollectionSynced(activeUid, 'products');
      }
      setCloudSyncStatus('synced');
      setLastSyncedTime((prev) => prev || new Date().toLocaleTimeString());
    }
    if (transactionsRef.current.length > 0) {
      markLocalCachePresent(activeUid, 'transactions');
      if (!getDeltaCursor(activeUid, 'transactions')) {
        const maxIso = computeMaxUpdatedAtIso(transactionsRef.current);
        if (maxIso) recordDeltaCursor(activeUid, 'transactions', maxIso);
      }
    }
    if (expensesRef.current.length > 0) {
      markLocalCachePresent(activeUid, 'expenses');
      if (!getDeltaCursor(activeUid, 'expenses')) {
        const maxIso = computeMaxUpdatedAtIso(expensesRef.current);
        if (maxIso) recordDeltaCursor(activeUid, 'expenses', maxIso);
      }
    }
  }, [firebaseUser?.uid, effectiveCloudStoreId, isIdbProductsHydrated, isOwnerAccount]);

  // Unified settings bundle sync moved below activeLanguage/activeCurrency declarations to prevent stale reads and eliminate 7 permanent onSnapshot streams.

  const resolvedSettingsStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
  const [shopControls] = useShopProtectionSettings(resolvedSettingsStoreId);

  const [activeLanguage, setActiveLanguage] = useState<AppLanguageCode>(() =>
    loadStoreLanguageLocal(resolvedSettingsStoreId)
  );
  const remoteStoreLanguage =
    activeBranchProfile?.settings?.language || storeProfile?.settings?.language;

  useEffect(() => {
    if (typeof remoteStoreLanguage === 'string' && remoteStoreLanguage.trim()) {
      const normalized = normalizeLanguageCode(remoteStoreLanguage);
      setActiveLanguage(normalized);
      saveStoreLanguageLocal(normalized, resolvedSettingsStoreId);
    } else {
      setActiveLanguage(loadStoreLanguageLocal(resolvedSettingsStoreId));
    }
  }, [resolvedSettingsStoreId, remoteStoreLanguage]);

  useEffect(() => {
    const onLangEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ storeId?: string; language?: AppLanguageCode }>;
      if (custom?.detail?.language) {
        setActiveLanguage(normalizeLanguageCode(custom.detail.language));
      } else {
        setActiveLanguage(loadStoreLanguageLocal(resolvedSettingsStoreId));
      }
    };
    window.addEventListener(STORE_LANGUAGE_EVENT, onLangEvent);
    return () => window.removeEventListener(STORE_LANGUAGE_EVENT, onLangEvent);
  }, [resolvedSettingsStoreId]);

  const handlePersistStoreLanguage = React.useCallback(
    (nextLang: AppLanguageCode) => {
      setActiveLanguage(nextLang);
      const targetSid =
        effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
      if (!isClientDemoMode && targetSid && targetSid !== '__unauthenticated__') {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: targetSid,
          description: `Language Preference: ${nextLang}`,
          data: {
            id: 'general',
            collection: 'settings',
            settingId: 'general',
            payload: { language: nextLang },
          },
        });
      }
    },
    [effectiveCloudStoreId, primaryCloudStoreId, isClientDemoMode]
  );

  const [activeCurrency, setActiveCurrency] = useState<StoreCurrencyCode>(() =>
    loadStoreCurrencyLocal(resolvedSettingsStoreId)
  );
  const remoteStoreCurrency =
    activeBranchProfile?.settings?.currency || storeProfile?.settings?.currency;

  useEffect(() => {
    if (typeof remoteStoreCurrency === 'string' && remoteStoreCurrency.trim()) {
      const normalized = normalizeCurrencyCode(remoteStoreCurrency);
      setActiveCurrency(normalized);
      saveStoreCurrencyLocal(normalized, resolvedSettingsStoreId);
    } else {
      setActiveCurrency(loadStoreCurrencyLocal(resolvedSettingsStoreId));
    }
  }, [resolvedSettingsStoreId, remoteStoreCurrency]);

  useEffect(() => {
    const onCurrencyEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ storeId?: string; currency?: StoreCurrencyCode }>;
      if (custom?.detail?.currency) {
        setActiveCurrency(normalizeCurrencyCode(custom.detail.currency));
      } else {
        setActiveCurrency(loadStoreCurrencyLocal(resolvedSettingsStoreId));
      }
    };
    window.addEventListener(STORE_CURRENCY_EVENT, onCurrencyEvent);
    return () => window.removeEventListener(STORE_CURRENCY_EVENT, onCurrencyEvent);
  }, [resolvedSettingsStoreId]);

  const handlePersistStoreCurrency = React.useCallback(
    (nextCurrency: StoreCurrencyCode) => {
      setActiveCurrency(nextCurrency);
      const targetSid =
        effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
      if (!isClientDemoMode && targetSid && targetSid !== '__unauthenticated__') {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: targetSid,
          description: `Currency Preference: ${nextCurrency}`,
          data: {
            id: 'general',
            collection: 'settings',
            settingId: 'general',
            payload: { currency: nextCurrency },
          },
        });
      }
    },
    [effectiveCloudStoreId, primaryCloudStoreId, isClientDemoMode]
  );

  const [storeExpenseCategories, setStoreExpenseCategories] = useState<string[]>(() =>
    loadExpenseCategoriesLocal(resolvedSettingsStoreId)
  );
  const remoteStoreExpenseCategories =
    activeBranchProfile?.settings?.expenseCategories || storeProfile?.settings?.expenseCategories;

  useEffect(() => {
    if (Array.isArray(remoteStoreExpenseCategories) && remoteStoreExpenseCategories.length > 0) {
      const normalized = normalizeExpenseCategories(remoteStoreExpenseCategories);
      saveExpenseCategoriesLocal(normalized, resolvedSettingsStoreId);
      setStoreExpenseCategories(normalized);
    } else {
      setStoreExpenseCategories(loadExpenseCategoriesLocal(resolvedSettingsStoreId));
    }
  }, [resolvedSettingsStoreId, remoteStoreExpenseCategories]);

  useEffect(() => {
    const onExpCatEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ storeId?: string; categories?: string[] }>;
      if (custom?.detail?.storeId && custom.detail.storeId !== resolvedSettingsStoreId) return;
      if (Array.isArray(custom?.detail?.categories)) {
        setStoreExpenseCategories(normalizeExpenseCategories(custom.detail.categories));
      } else {
        setStoreExpenseCategories(loadExpenseCategoriesLocal(resolvedSettingsStoreId));
      }
    };
    window.addEventListener(EXPENSE_CATEGORIES_EVENT, onExpCatEvent);
    return () => window.removeEventListener(EXPENSE_CATEGORIES_EVENT, onExpCatEvent);
  }, [resolvedSettingsStoreId]);

  // One-shot session/cache-gated loader for store settings, security, M-Pesa, language & currency
  useEffect(() => {
    const activeUid = isOwnerAccount ? (effectiveCloudStoreId || firebaseUser?.uid) : effectiveCloudStoreId;
    if (!isCloudAuthReady || !activeUid || isCloudQuotaExceeded || !isIdbProductsHydrated) return;
    let cancelled = false;

    fetchStoreSettingsBundleFromCloud(activeUid)
      .then((bundle) => {
        if (cancelled || !bundle) return;
        if (bundle.security_config) {
          const cfg = bundle.security_config;
          if (typeof cfg.requirePinOnStartup === 'boolean') {
            setRequirePinOnStartup(cfg.requirePinOnStartup);
            safeSetJSON('retail_pos_require_pin_startup', cfg.requirePinOnStartup);
          }
          if (typeof cfg.biometricUnlockEnabled === 'boolean') {
            setBiometricUnlockEnabled(cfg.biometricUnlockEnabled);
            safeSetJSON('retail_pos_biometric_unlock', cfg.biometricUnlockEnabled);
          }
          if (cfg.masterPin && cfg.masterPin.trim().length >= 4) {
            setMasterPin(cfg.masterPin.trim());
            safeSetJSON('retail_pos_master_pin', cfg.masterPin.trim());
            safeSetJSON('rofani_app_pin', cfg.masterPin.trim());
          }
        }
        if (bundle.mpesa_config && typeof bundle.mpesa_config === 'object') {
          const remoteConfig = bundle.mpesa_config;
          const current = loadMpesaConfig();
          const merged = {
            ...current,
            shortcode: remoteConfig.shortcode?.trim() || current.shortcode || '',
            storeNumber: remoteConfig.storeNumber?.trim() || current.storeNumber || '',
            shortcodeType: remoteConfig.shortcodeType || current.shortcodeType || 'till',
            storeDisplayName: remoteConfig.storeDisplayName?.trim() || current.storeDisplayName || 'Rofani POS',
            environment: remoteConfig.environment || current.environment || 'production',
            mode: remoteConfig.mode || current.mode || 'live_daraja',
          };
          safeSetJSON('rofani_pos_mpesa_config', merged);
        }
        if (bundle.transaction && typeof bundle.transaction === 'object') {
          saveTransactionSettingsLocal(normalizeTransactionSettings(bundle.transaction), activeUid);
        }
        if (bundle.shop_controls && typeof bundle.shop_controls === 'object') {
          saveShopProtectionSettingsLocal(normalizeShopProtectionSettings(bundle.shop_controls), activeUid);
        }
        if (bundle.item && typeof bundle.item === 'object') {
          saveItemSettingsLocal(normalizeItemSettings(bundle.item), activeUid);
        }
        if (typeof bundle.general?.language === 'string' && bundle.general.language.trim()) {
          const normLang = normalizeLanguageCode(bundle.general.language);
          saveStoreLanguageLocal(normLang, activeUid);
          setActiveLanguage(normLang);
        }
        if (typeof bundle.general?.currency === 'string' && bundle.general.currency.trim()) {
          const normCurr = normalizeCurrencyCode(bundle.general.currency);
          saveStoreCurrencyLocal(normCurr, activeUid);
          setActiveCurrency(normCurr);
        }
        if (Array.isArray(bundle.general?.expenseCategories) && bundle.general.expenseCategories.length > 0) {
          const normExpCats = normalizeExpenseCategories(bundle.general.expenseCategories);
          saveExpenseCategoriesLocal(normExpCats, activeUid);
          setStoreExpenseCategories(normExpCats);
        }
      })
      .catch((err) => {
        if (!isQuotaExceededError(err)) {
          console.warn('Store settings bundle sync notice:', err);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isCloudAuthReady, isCloudQuotaExceeded, firebaseUser?.uid, effectiveCloudStoreId, isOwnerAccount, isIdbProductsHydrated]);

  const applyPinHydratedData = useCallback(
    (
      targetStoreId: string,
      hydrated: Awaited<ReturnType<typeof hydrateStoreCatalogForPinSession>>
    ) => {
      if (getActiveTenantStoreId() !== targetStoreId) return;
      if (hydrated.bundle) {
        const b = hydrated.bundle;
        if (b.security_config?.masterPin && b.security_config.masterPin.trim().length >= 4) {
          const cloudPin = b.security_config.masterPin.trim();
          setMasterPin(cloudPin);
          safeSetJSON('retail_pos_master_pin', cloudPin);
          safeSetJSON('rofani_app_pin', cloudPin);
        }
        if (b.transaction && typeof b.transaction === 'object') {
          saveTransactionSettingsLocal(normalizeTransactionSettings(b.transaction), targetStoreId);
        }
        if (b.shop_controls && typeof b.shop_controls === 'object') {
          saveShopProtectionSettingsLocal(normalizeShopProtectionSettings(b.shop_controls), targetStoreId);
        }
        if (b.item && typeof b.item === 'object') {
          saveItemSettingsLocal(normalizeItemSettings(b.item), targetStoreId);
        }
        if (typeof b.general?.language === 'string' && b.general.language.trim()) {
          const normLang = normalizeLanguageCode(b.general.language);
          saveStoreLanguageLocal(normLang, targetStoreId);
          setActiveLanguage(normLang);
        }
        if (typeof b.general?.currency === 'string' && b.general.currency.trim()) {
          const normCurr = normalizeCurrencyCode(b.general.currency);
          saveStoreCurrencyLocal(normCurr, targetStoreId);
          setActiveCurrency(normCurr);
        }
        if (Array.isArray(b.general?.expenseCategories) && b.general.expenseCategories.length > 0) {
          const normExpCats = normalizeExpenseCategories(b.general.expenseCategories);
          saveExpenseCategoriesLocal(normExpCats, targetStoreId);
          setStoreExpenseCategories(normExpCats);
        }
      }
      if (hydrated.storeProfile) {
        const prof = hydrated.storeProfile;
        const hydratedSettings = loadUnifiedStoreSettings(prof.id, prof);
        const resolvedFeatures = hydratedSettings.features || prof.features || loadShopFeatures(prof.id);
        const cleanName = hydratedSettings.storeName || prof.storeName || 'Rofani POS';
        const mergedProfile: StoreSubscriptionProfile = {
          ...prof,
          storeName: cleanName,
          phone: hydratedSettings.phone || prof.phone || '',
          ...(resolvedFeatures ? { features: resolvedFeatures } : {}),
          storeSettings: { ...hydratedSettings, storeName: cleanName },
        };
        setStoreProfile(mergedProfile);
        safeSetJSON('rofani_pos_store_profile', mergedProfile);
        if (typeof prof.masterPin === 'string' && prof.masterPin.trim().length >= 4) {
          const cloudPin = prof.masterPin.trim();
          setMasterPin(cloudPin);
          safeSetJSON('retail_pos_master_pin', cloudPin);
          safeSetJSON('rofani_app_pin', cloudPin);
        }
        saveUnifiedStoreSettingsLocal(prof.id, { ...hydratedSettings, storeName: cleanName });
        if (resolvedFeatures) {
          syncShopFeaturesToModuleSettings(resolvedFeatures, prof.id);
        }
        if (prof.settings?.language) {
          const normLang = normalizeLanguageCode(prof.settings.language);
          saveStoreLanguageLocal(normLang, prof.id);
          setActiveLanguage(normLang);
        }
        if (prof.settings?.currency) {
          const normCurr = normalizeCurrencyCode(prof.settings.currency);
          saveStoreCurrencyLocal(normCurr, prof.id);
          setActiveCurrency(normCurr);
        }
        setStores((prev) =>
          prev.length === 0
            ? [
                {
                  id: 'store-main',
                  name: cleanName,
                  code: 'MAIN-01',
                  city: prof.locationPin?.city || prof.branchCity || '',
                  address: prof.locationPin?.address || prof.branchAddress || '',
                  country: prof.locationPin?.country || 'Kenya',
                  phone: mergedProfile.phone || '',
                  isMainBranch: true,
                  active: true,
                },
              ]
            : prev.map((s, idx) =>
                idx === 0 || s.id === 'store-main'
                  ? { ...s, name: cleanName, phone: mergedProfile.phone || s.phone }
                  : s
              )
        );
      }
      if (hydrated.products.length > 0) {
        const deletedIds = getDeletedProductIds();
        const pendingMap = getPendingProductMap();
        const merged = mergeProductListsByTimestamp(
          productsRef.current,
          hydrated.products,
          deletedIds,
          pendingMap
        );
        if (haveProductListsChanged(productsRef.current, merged)) {
          productsRef.current = merged;
          setProducts(merged);
          safeSetJSON('retail_pos_products', merged);
        }
      }
      if (hydrated.offers.length > 0) {
        setOffers(hydrated.offers);
        safeSetJSON('retail_pos_offers', hydrated.offers);
      }
    },
    []
  );

  // One-shot catalog & store profile hydration for PIN-signed-in staff phones without Google auth
  useEffect(() => {
    const pinStoreId = staffPinSession?.storeId;
    if (!pinStoreId || isClientDemoMode || isCloudAuthReady || isCloudQuotaExceeded || !isIdbProductsHydrated) {
      return;
    }
    const needsProfile = !storeProfile || storeProfile.id !== pinStoreId;
    const needsCatalog =
      productsRef.current.length === 0 && !hasLocalCacheMarker(pinStoreId, 'products');
    if (!needsProfile && !needsCatalog) {
      return;
    }
    if (hasFetchedThisSession(pinStoreId, 'products') && !needsProfile) {
      return;
    }

    let cancelled = false;
    hydrateStoreCatalogForPinSession(pinStoreId)
      .then((hydrated) => {
        if (!cancelled) {
          applyPinHydratedData(pinStoreId, hydrated);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    staffPinSession?.storeId,
    isClientDemoMode,
    isCloudAuthReady,
    isCloudQuotaExceeded,
    isIdbProductsHydrated,
    storeProfile?.id,
    applyPinHydratedData,
  ]);

  const activeMasterPinSyncStoreId = useMemo(() => {
    if (isClientDemoMode) return '';
    const candidate = (
      effectiveCloudStoreId ||
      staffPinSession?.storeId ||
      verifiedStaffStoreId ||
      pendingStaffInvite?.storeId ||
      staffInviteLockStoreId ||
      ''
    ).trim();
    if (!candidate || candidate === UNAUTHENTICATED_SCOPE_ID || isClientDemoScope(candidate)) {
      return '';
    }
    return candidate;
  }, [
    isClientDemoMode,
    effectiveCloudStoreId,
    staffPinSession?.storeId,
    verifiedStaffStoreId,
    pendingStaffInvite?.storeId,
    staffInviteLockStoreId,
  ]);

  const reconcileActiveWorkerWithRoster = useCallback(
    (roster: User[]) => {
      if (!Array.isArray(roster) || roster.length === 0) return;
      const activeUser = currentUserRef.current;
      const pinWorkerId = (staffPinSession?.workerId || '').trim();
      const targetId = pinWorkerId || (activeUser?.id || '').trim();
      const targetEmail = (activeUser?.email || firebaseUser?.email || '').trim().toLowerCase();

      const matched =
        (targetId ? roster.find((u) => u.id === targetId) : undefined) ||
        (targetEmail
          ? roster.find((u) => (u.email || '').trim().toLowerCase() === targetEmail)
          : undefined);
      if (!matched) return;

      // Never overwrite an owner Google account session via staff roster sync
      if (!isStaffInviteModeActive && isOwnerAccount && isProtectedOwnerAccount(activeUser)) {
        return;
      }

      const nextUser = isStaffInviteModeActive
        ? sanitizeWorkerAsCashierSessionUser(matched)
        : normalizeUserRecord(matched) || matched;

      const changed =
        !activeUser ||
        activeUser.id !== nextUser.id ||
        activeUser.name !== nextUser.name ||
        activeUser.role !== nextUser.role ||
        activeUser.status !== nextUser.status ||
        activeUser.pin !== nextUser.pin ||
        activeUser.updatedAt !== nextUser.updatedAt ||
        JSON.stringify(activeUser.roles || []) !== JSON.stringify(nextUser.roles || []) ||
        JSON.stringify(activeUser.assignedRoles || []) !== JSON.stringify(nextUser.assignedRoles || []) ||
        JSON.stringify(activeUser.permissions || {}) !== JSON.stringify(nextUser.permissions || {});

      if (changed) {
        currentUserRef.current = nextUser;
        setCurrentUser(nextUser);
        safeSetJSON('retail_pos_active_user', nextUser);
      }
    },
    [isStaffInviteModeActive, isOwnerAccount, staffPinSession?.workerId, firebaseUser?.email]
  );

  const reconcileActiveWorkerWithRosterRef = useRef(reconcileActiveWorkerWithRoster);
  reconcileActiveWorkerWithRosterRef.current = reconcileActiveWorkerWithRoster;

  const [isNetworkOnlineForListeners, setIsNetworkOnlineForListeners] = useState<boolean>(() =>
    getIsOnline()
  );
  useEffect(() => {
    const syncNetworkListenerFlag = () => setIsNetworkOnlineForListeners(getIsOnline());
    window.addEventListener('online', syncNetworkListenerFlag);
    window.addEventListener('offline', syncNetworkListenerFlag);
    return () => {
      window.removeEventListener('online', syncNetworkListenerFlag);
      window.removeEventListener('offline', syncNetworkListenerFlag);
    };
  }, []);

  const topLevelCloudListenerStoreId = useMemo(() => {
    if (
      isClientDemoMode ||
      isCloudQuotaExceeded ||
      !isCloudAuthReady ||
      !isIdbProductsHydrated
    ) {
      return '';
    }
    const candidate = (
      (isOwnerAccount ? effectiveCloudStoreId || firebaseUser?.uid : effectiveCloudStoreId) ||
      activeMasterPinSyncStoreId ||
      ''
    ).trim();
    if (!candidate || candidate === UNAUTHENTICATED_SCOPE_ID || isClientDemoScope(candidate)) {
      return '';
    }
    return candidate;
  }, [
    isClientDemoMode,
    isCloudQuotaExceeded,
    isCloudAuthReady,
    isIdbProductsHydrated,
    isOwnerAccount,
    effectiveCloudStoreId,
    firebaseUser?.uid,
    activeMasterPinSyncStoreId,
  ]);

  const [isPageVisibleForListeners, setIsPageVisibleForListeners] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
  );

  // Pause all Firestore connections & scoped listeners immediately when tab is hidden or phone is locked (visibilitychange / pagehide)
  useEffect(() => {
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        setIsPageVisibleForListeners(false);
        tearDownAllCloudListeners();
        void pauseFirestoreNetwork();
      } else if (document.visibilityState === 'visible') {
        setIsPageVisibleForListeners(true);
        if (isNetworkOnlineForListeners && !getIsQuotaExceeded()) {
          void resumeFirestoreNetwork();
        }
      }
    };

    const handlePageHide = () => {
      setIsPageVisibleForListeners(false);
      tearDownAllCloudListeners();
      void pauseFirestoreNetwork();
    };

    // Apply initial visibility state on boot
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      setIsPageVisibleForListeners(false);
      tearDownAllCloudListeners();
      void pauseFirestoreNetwork();
    }

    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isNetworkOnlineForListeners]);

  // Top-level scoped real-time listener #1 (mounted ONCE per active storeId, paused when hidden/offline):
  // Single stores/{storeId} summary document (decoupled from isShopOwner so role resolution never re-attaches it)
  useEffect(() => {
    const storeId = topLevelCloudListenerStoreId;
    if (!storeId || !isNetworkOnlineForListeners || !isPageVisibleForListeners || getIsQuotaExceeded()) {
      return;
    }
    if (!canAttemptCloudRead()) {
      return;
    }

    const handleScopedQuotaOrWarn = (err: any) => {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
        tearDownAllCloudListeners();
      }
    };

    const unsubStoreSummary = subscribeToLiveStoreSummaryDoc(
      storeId,
      (liveProf) => {
        if (!liveProf) return;
        const existingRef = storeProfileRef.current;
        const nextProfile =
          existingRef && existingRef.id === liveProf.id
            ? mergeStoreProfilesNonEmpty(existingRef, liveProf)
            : liveProf;
        const hydratedSettings = loadUnifiedStoreSettings(nextProfile.id, nextProfile);
        const resolvedFeatures =
          hydratedSettings.features || nextProfile.features || loadShopFeatures(nextProfile.id);
        const cleanStoreName = hydratedSettings.storeName
          ? isLegacyRofaniStoreBrand(hydratedSettings.storeName)
            ? 'Rofani POS'
            : hydratedSettings.storeName
          : isLegacyRofaniStoreBrand(nextProfile.storeName)
          ? 'Rofani POS'
          : nextProfile.storeName || 'Rofani POS';
        const mergedProfile: StoreSubscriptionProfile = {
          ...nextProfile,
          storeName: cleanStoreName,
          ...(resolvedFeatures ? { features: resolvedFeatures } : {}),
          storeSettings: {
            ...hydratedSettings,
            storeName: cleanStoreName,
          },
        };
        setStoreProfile((prev) => {
          if (
            prev &&
            prev.id === mergedProfile.id &&
            prev.updatedAt === mergedProfile.updatedAt &&
            prev.storeName === mergedProfile.storeName &&
            prev.masterPin === mergedProfile.masterPin &&
            prev.workersUpdatedAt === mergedProfile.workersUpdatedAt
          ) {
            return prev;
          }
          safeSetJSON('rofani_pos_store_profile', mergedProfile);
          void saveToIDB(`rofani_idb_store_profile_${mergedProfile.id}`, mergedProfile);
          return mergedProfile;
        });
        if (typeof liveProf.masterPin === 'string' && liveProf.masterPin.trim().length >= 4) {
          const cleanPin = liveProf.masterPin.trim();
          setMasterPin((curr) => (curr === cleanPin ? curr : cleanPin));
          safeSetJSON('retail_pos_master_pin', cleanPin);
          safeSetJSON('rofani_app_pin', cleanPin);
        }
        if (
          liveProf.cashBalanceSummary &&
          typeof liveProf.cashBalanceSummary.balance === 'number' &&
          Number.isFinite(liveProf.cashBalanceSummary.balance) &&
          typeof liveProf.cashBalanceSummary.asOfTimestamp === 'number' &&
          Number.isFinite(liveProf.cashBalanceSummary.asOfTimestamp)
        ) {
          saveCashBalanceSummary(storeId, liveProf.cashBalanceSummary);
        }
        if (Array.isArray(liveProf.workers) && liveProf.workers.length > 0) {
          const { merged: mergedWorkers } = mergeRecordsWithConflictDetection<User>({
            recordType: 'user',
            localRecords: allUsersRef.current,
            incomingRecords: liveProf.workers,
            pendingMap: getPendingRecordMap<User>('user'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Live Store Summary Workers Sync',
          });
          if (haveUserListsChanged(allUsersRef.current, mergedWorkers)) {
            allUsersRef.current = mergedWorkers;
            setAllUsers(mergedWorkers);
            cacheTenantArrayLocally('retail_pos_users', storeId, mergedWorkers, 'users');
          }
          reconcileActiveWorkerWithRosterRef.current(mergedWorkers);
        }
      },
      handleScopedQuotaOrWarn
    );

    return () => {
      unsubStoreSummary();
    };
  }, [topLevelCloudListenerStoreId, isNetworkOnlineForListeners, isPageVisibleForListeners]);

  // Top-level scoped real-time listener #2 (owner only, paused when hidden/offline):
  // Strictly today's active sales / delta updates since last cursor (owner OR permitted worker)
  const canListenLiveTodaySales =
    isShopOwner ||
    canViewAllSalesPermission(currentUser) ||
    canViewTodaySalesPermission(currentUser);
  useEffect(() => {
    const storeId = topLevelCloudListenerStoreId;
    if (
      !canListenLiveTodaySales ||
      !storeId ||
      !isNetworkOnlineForListeners ||
      !isPageVisibleForListeners ||
      getIsQuotaExceeded()
    ) {
      return;
    }
    if (!canAttemptCloudRead()) {
      return;
    }

    const handleScopedQuotaOrWarn = (err: any) => {
      const errCode = String(err?.code || '').trim();
      const errMsg = String(err?.message || err || 'read-error').trim();
      const errLabel = (errCode && !errMsg.includes(errCode) ? `${errCode}: ${errMsg}` : errMsg).slice(0, 180);
      const isPermErr = /permission-denied|insufficient|missing or insufficient/i.test(
        `${errCode} ${errMsg}`
      );
      setLastSyncError(`live_sales: ${errLabel}`);
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
        tearDownAllCloudListeners();
      } else {
        setCloudSyncStatus('error');
        if (isPermErr) {
          pushActivityAlert(
            'danger',
            'Firestore Permission Error (Live Sales)',
            `Cannot read stores/${storeId}/sales: ${errLabel}`
          );
        }
      }
    };

    const unsubTodaySales = subscribeToLiveTodaySales(
      storeId,
      (liveTodaySales) => {
        if (!liveTodaySales || liveTodaySales.length === 0) return;
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
          recordType: 'transaction',
          localRecords: transactionsRef.current,
          incomingRecords: liveTodaySales,
          pendingMap: getPendingRecordMap<Transaction>('sale'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Live Today Sales Sync',
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        if (haveTransactionListsChanged(transactionsRef.current, merged)) {
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          safeSetJSON('pos_store_sales', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_transactions', storeId), merged).catch(() => {});
            saveToIDB(resolveTenantStorageKey('pos_store_sales', storeId), merged).catch(() => {});
          } catch {}
        }
        if (conflicts.length > 0) {
          enqueueSyncConflicts(conflicts, false);
        }
        setLastSyncError((prev) => (prev && prev.startsWith('live_sales:') ? null : prev));
        setCloudSyncStatus('synced');
        setLastSyncedTime(new Date().toLocaleTimeString());
      },
      handleScopedQuotaOrWarn
    );

    return () => {
      unsubTodaySales();
    };
  }, [topLevelCloudListenerStoreId, isNetworkOnlineForListeners, isPageVisibleForListeners, canListenLiveTodaySales]);

  // Always hydrate customers & suppliers directly from IndexedDB on screen open (even offline or in daily quota mode)
  useEffect(() => {
    if (activeTab !== 'contacts' && activeTab !== 'purchasing') return;
    const activeScope = getActiveTenantStoreId();
    if (!activeScope || activeScope === UNAUTHENTICATED_SCOPE_ID) return;
    let cancelled = false;
    const needsCust = activeTab === 'contacts' && customersRef.current.length === 0;
    const needsSupp = suppliersRef.current.length === 0;
    if (needsCust || needsSupp) {
      setIsContactsCacheHydrating(true);
    }
    const candidateScopes = Array.from(
      new Set([
        activeScope,
        ...resolveLocalStorageScopesForCloud(effectiveCloudStoreId || activeScope),
      ])
    ).filter(Boolean);

    const hydrateContactsFromIDB = async () => {
      try {
        const readSnapshotFallback = async (field: 'customers' | 'suppliers'): Promise<any[]> => {
          for (const scope of candidateScopes) {
            for (const snapBaseKey of ['rofani_pos_last_snapshot', 'rofani_pos_auto_backup']) {
              try {
                const snap = (await getFromIDB(resolveTenantStorageKey(snapBaseKey, scope)).catch(() => null)) as any;
                if (snap && Array.isArray(snap[field]) && snap[field].length > 0) {
                  return snap[field];
                }
              } catch {}
            }
          }
          return [];
        };

        if (activeTab === 'contacts') {
          let idbCust: Customer[] = [];
          for (const scope of candidateScopes) {
            const key = resolveTenantStorageKey('retail_pos_customers', scope);
            const staged = getPendingIDBMigrationValue(key);
            if (Array.isArray(staged) && staged.length > 0) {
              idbCust = staged as Customer[];
              break;
            }
            const cached = (await getFromIDB(key).catch(() => null)) as Customer[] | null;
            if (Array.isArray(cached) && cached.length > 0) {
              idbCust = cached;
              break;
            }
            try {
              const raw = readTenantStorageRaw('retail_pos_customers', scope);
              if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  idbCust = parsed as Customer[];
                  break;
                }
              }
            } catch {}
          }
          if (idbCust.length === 0) {
            idbCust = (await readSnapshotFallback('customers')) as Customer[];
          }
          if (!cancelled && idbCust.length > 0) {
            const mergedCust = mergeLocalSnapshotsPreferringNewest<Customer>(
              'customer',
              customersRef.current,
              idbCust,
              { pendingMap: getPendingRecordMap<Customer>('customer'), preferSecondaryOnTie: false }
            );
            if (mergedCust.length > 0 && haveIdTimestampListsChanged(customersRef.current, mergedCust)) {
              customersRef.current = mergedCust;
              setCustomersState(mergedCust);
              safeSetJSON('retail_pos_customers', mergedCust);
            }
            if (mergedCust.length > 0) {
              saveToIDB(resolveTenantStorageKey('retail_pos_customers', activeScope), mergedCust).catch(() => {});
            }
          }
        }

        let idbSupp: Supplier[] = [];
        for (const scope of candidateScopes) {
          const key = resolveTenantStorageKey('retail_pos_suppliers', scope);
          const staged = getPendingIDBMigrationValue(key);
          if (Array.isArray(staged) && staged.length > 0) {
            idbSupp = staged as Supplier[];
            break;
          }
          const cached = (await getFromIDB(key).catch(() => null)) as Supplier[] | null;
          if (Array.isArray(cached) && cached.length > 0) {
            idbSupp = cached;
            break;
          }
          try {
            const raw = readTenantStorageRaw('retail_pos_suppliers', scope);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed) && parsed.length > 0) {
                idbSupp = parsed as Supplier[];
                break;
              }
            }
          } catch {}
        }
        if (idbSupp.length === 0) {
          idbSupp = (await readSnapshotFallback('suppliers')) as Supplier[];
        }
        if (!cancelled && idbSupp.length > 0) {
          const deletedSupplierIds: Set<string> = new Set(
            safeGetJSON<string[]>('retail_pos_deleted_suppliers', [])
          );
          const mergedSupp = mergeLocalSnapshotsPreferringNewest<Supplier>(
            'supplier',
            suppliersRef.current,
            idbSupp,
            {
              deletedIds: deletedSupplierIds,
              pendingMap: getPendingRecordMap<Supplier>('supplier'),
              preferSecondaryOnTie: false,
            }
          );
          if (mergedSupp.length > 0 && haveIdTimestampListsChanged(suppliersRef.current, mergedSupp)) {
            suppliersRef.current = mergedSupp;
            setSuppliersState(mergedSupp);
            safeSetJSON('retail_pos_suppliers', mergedSupp);
          }
          if (mergedSupp.length > 0) {
            saveToIDB(resolveTenantStorageKey('retail_pos_suppliers', activeScope), mergedSupp).catch(() => {});
          }
        }
      } finally {
        if (!cancelled) {
          setIsContactsCacheHydrating(false);
        }
      }
    };

    void hydrateContactsFromIDB();
    return () => {
      cancelled = true;
    };
  }, [activeTab, effectiveCloudStoreId]);

  // One-time get() on page open (activeTab) with strict IndexedDB/local cache + in-flight deduplication
  // Ensures switching views (Home, Dashboard, Items, Reports) triggers ZERO Firestore reads once cached/hydrated.
  const inFlightPageOpenChannelsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const storeId = topLevelCloudListenerStoreId;
    if (!storeId || !isNetworkOnlineForListeners || getIsQuotaExceeded() || !isIdbProductsHydrated) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (!canAttemptCloudRead()) {
      return;
    }
    const guardPageOpenChannel = (channel: string, run: () => Promise<any>) => {
      const flightKey = `${storeId}::${channel}`;
      if (inFlightPageOpenChannelsRef.current.has(flightKey)) return;
      inFlightPageOpenChannelsRef.current.add(flightKey);
      void run().finally(() => {
        inFlightPageOpenChannelsRef.current.delete(flightKey);
      });
    };

    let cancelled = false;

    const handleQuotaOrWarn = (err: any) => {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
      }
    };

    const runPageOpenLoad = async () => {
      if (isOwnerOnlyFinancialTab(activeTab) && !canUserAccessTab(currentUser, activeTab, isShopOwner)) {
        return;
      }
      await hydrateSyncMetaFromIDB(storeId);
      if (cancelled || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) {
        return;
      }

      if (activeTab === 'pos' || activeTab === 'inventory' || activeTab === 'stocktake') {
        const isBlankMode = safeGetJSON<boolean>('rofani_pos_blank_mode', false);
        const alreadyFetchedProductsThisSession = hasFetchedThisSession(storeId, 'products');
        const freshProducts = await isProductsCacheFreshAsync(storeId, CATALOG_DELTA_CACHE_TTL_MS);
        const hasInMemoryCatalog = productsRef.current.length > 0;
        if (!isBlankMode && !alreadyFetchedProductsThisSession && !freshProducts && !hasInMemoryCatalog && !cancelled) {
          guardPageOpenChannel('products', () =>
            fetchProductsFromCloud(storeId)
              .then((cloudProducts) => {
                if (cancelled || !cloudProducts || cloudProducts.length === 0) return;
                const deletedIds = getDeletedProductIds();
                const pendingMap = getPendingProductMap();
                const { merged, conflicts } = mergeRecordsWithConflictDetection<Product>({
                  recordType: 'product',
                  localRecords: productsRef.current,
                  incomingRecords: cloudProducts,
                  deletedIds,
                  pendingMap,
                  resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                  sourceLabel: 'Incremental Catalog Sync',
                });
                void saveAllProductImagesToIndexedDB(merged);
                recordLastCatalogSync(storeId, merged);
                if (haveProductListsChanged(productsRef.current, merged)) {
                  productsRef.current = merged;
                  setProducts(merged);
                  try {
                    saveToIDB(resolveTenantStorageKey('retail_pos_products'), merged);
                  } catch {}
                }
                if (conflicts.length > 0) {
                  enqueueSyncConflicts(conflicts, true);
                }
                setLastSyncedTime(new Date().toLocaleTimeString());
              })
              .catch(handleQuotaOrWarn)
          );
        }

        if (
          (activeTab === 'inventory' || activeTab === 'stocktake') &&
          !hasLocalCacheMarker(storeId, 'inventory_ledgers') &&
          !hasFetchedThisSession(storeId, 'inventory_ledgers') &&
          !isStoreChannelCacheFresh('offers', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          guardPageOpenChannel('inventory_ledgers', () =>
            fetchInventoryLedgersFromCloud(storeId)
              .then(({ offers: cloudOffers, stockAudits: cloudAudits, badStockRecords: cloudBadStock }) => {
                if (cancelled) return;
                if (cloudOffers && cloudOffers.length > 0) {
                  setOffers((prev) => mergeByTimestampList(prev, cloudOffers, 'updatedAt'));
                }
                if (cloudAudits && cloudAudits.length > 0) {
                  setStockAudits((prev) => mergeByTimestampList(prev, cloudAudits, 'auditDate'));
                }
                if (cloudBadStock && cloudBadStock.length > 0) {
                  setBadStockRecords((prev) => mergeByTimestampList(prev, cloudBadStock, 'date'));
                }
              })
              .catch(handleQuotaOrWarn)
          );
        }
      } else if (activeTab === 'purchasing') {
        if (
          !hasLocalCacheMarker(storeId, 'purchase_ledgers') &&
          !hasFetchedThisSession(storeId, 'purchase_ledgers') &&
          !isStoreChannelCacheFresh('purchase_orders', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          guardPageOpenChannel('purchase_ledgers', () =>
            fetchPurchaseLedgersFromCloud(storeId)
              .then(({ purchaseOrders: cloudOrders, purchaseReturns: cloudReturns }) => {
                if (cancelled) return;
                if (cloudOrders && cloudOrders.length > 0) {
                  setPurchaseOrders((prev) => mergeByTimestampList(prev, cloudOrders, 'updatedAt'));
                }
                if (cloudReturns && cloudReturns.length > 0) {
                  setPurchaseReturns((prev) => mergeByTimestampList(prev, cloudReturns, 'updatedAt'));
                }
              })
              .catch(handleQuotaOrWarn)
          );
        }
        if (
          !hasFetchedThisSession(storeId, 'suppliers') &&
          !hasLocalCacheMarker(storeId, 'suppliers') &&
          !isStoreChannelCacheFresh('suppliers', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          guardPageOpenChannel('suppliers', () =>
            fetchSuppliersFromCloud(storeId)
              .then((cloudSuppliers) => {
                if (cancelled || !cloudSuppliers || cloudSuppliers.length === 0) return;
                const { merged } = mergeRecordsWithConflictDetection<Supplier>({
                  recordType: 'supplier',
                  localRecords: suppliersRef.current,
                  incomingRecords: cloudSuppliers,
                  pendingMap: getPendingRecordMap<Supplier>('supplier'),
                  resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                  sourceLabel: 'Page-Open Suppliers Sync',
                });
                if (merged.length > 0 && merged.length >= suppliersRef.current.length) {
                  suppliersRef.current = merged;
                  setSuppliers(merged);
                  safeSetJSON('retail_pos_suppliers', merged);
                  for (const scope of resolveLocalStorageScopesForCloud(storeId)) {
                    saveToIDB(resolveTenantStorageKey('retail_pos_suppliers', scope), merged).catch(() => {});
                  }
                }
              })
              .catch(handleQuotaOrWarn)
          );
        }
      } else if (activeTab === 'reports' || activeTab === 'cashmanagement') {
        const actor = currentUserRef.current;
        const canLoadSales =
          isShopOwner ||
          canViewAllSalesPermission(actor) ||
          canViewTodaySalesPermission(actor);
        const canLoadExpenses =
          isShopOwner ||
          canViewAllExpensesPermission(actor) ||
          canViewOwnExpensesPermission(actor);
        const canLoadCash =
          isShopOwner ||
          canViewBankAndTillStatementPermission(actor) ||
          canLoadSales ||
          canLoadExpenses;
        // Note: Today's active sales stream live via subscribeToLiveTodaySales.
        // Historical reports & ranges (7D/14D/30D) load strictly on-demand inside ReportsView via handleSyncReportDateRange.
        if (
          canLoadSales &&
          activeTab === 'cashmanagement' &&
          !hasLocalCacheMarker(storeId, 'transactions') &&
          !hasFetchedThisSession(storeId, 'transactions') &&
          !isStoreChannelCacheFresh('transactions', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchTodayAndYesterdaySalesFromCloud(storeId)
            .then((cloudSales) => {
              if (cancelled || !cloudSales || cloudSales.length === 0) return;
              const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
                recordType: 'transaction',
                localRecords: transactionsRef.current,
                incomingRecords: cloudSales,
                pendingMap: getPendingRecordMap<Transaction>('sale'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Cashbook Sales Sync',
              });
              merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
              if (haveTransactionListsChanged(transactionsRef.current, merged)) {
                transactionsRef.current = merged;
                setTransactions(merged);
                safeSetJSON('retail_pos_transactions', merged);
                safeSetJSON('pos_store_sales', merged);
              }
              if (conflicts.length > 0) {
                enqueueSyncConflicts(conflicts, true);
              }
              setLastSyncedTime(new Date().toLocaleTimeString());
            })
            .catch(handleQuotaOrWarn);
        }
        if (
          canLoadCash &&
          cashTransactionsRef.current.length === 0 &&
          !hasLocalCacheMarker(storeId, 'cash_transactions') &&
          !hasFetchedThisSession(storeId, 'cash_transactions') &&
          !isStoreChannelCacheFresh('cash_transactions', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          guardPageOpenChannel('cash_transactions', () =>
            fetchCashTransactionsFromCloud(storeId)
              .then((cloudCash) => {
                if (cancelled || !cloudCash || cloudCash.length === 0) return;
                setCashTransactions((prev) => mergeByTimestampList(prev, cloudCash, 'date'));
              })
              .catch(handleQuotaOrWarn)
          );
        }
        if (
          canLoadExpenses &&
          activeTab === 'cashmanagement' &&
          !hasLocalCacheMarker(storeId, 'expenses') &&
          !hasFetchedThisSession(storeId, 'expenses') &&
          !isStoreChannelCacheFresh('expenses', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchExpensesFromCloud(storeId)
            .then((cloudExpenses) => {
              if (cancelled || !cloudExpenses || cloudExpenses.length === 0) return;
              const { merged, conflicts } = mergeRecordsWithConflictDetection<Expense>({
                recordType: 'expense',
                localRecords: expensesRef.current,
                incomingRecords: cloudExpenses,
                pendingMap: getPendingRecordMap<Expense>('expense'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Expenses Sync',
              });
              merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
              expensesRef.current = merged;
              setExpenses(merged);
              if (conflicts.length > 0) {
                enqueueSyncConflicts(conflicts, true);
              }
            })
            .catch(handleQuotaOrWarn);
        }
      } else if (activeTab === 'cashinhand') {
        const actor = currentUserRef.current;
        const canLoadCash =
          isShopOwner ||
          canViewBankAndTillStatementPermission(actor) ||
          canViewAllSalesPermission(actor) ||
          canViewTodaySalesPermission(actor);
        if (
          canLoadCash &&
          cashTransactionsRef.current.length === 0 &&
          !hasLocalCacheMarker(storeId, 'cash_transactions') &&
          !hasFetchedThisSession(storeId, 'cash_transactions') &&
          !isStoreChannelCacheFresh('cash_transactions', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          guardPageOpenChannel('cash_transactions', () =>
            fetchCashTransactionsFromCloud(storeId)
              .then((cloudCash) => {
                if (cancelled) return;
                if (cloudCash && cloudCash.length > 0) {
                  setCashTransactions((prev) => mergeByTimestampList(prev, cloudCash, 'date'));
                }
              })
              .catch(handleQuotaOrWarn)
          );
        }
      } else if (isShopOwner && activeTab === 'bankaccounts') {
        if (
          !hasLocalCacheMarker(storeId, 'bankAccounts') &&
          !hasFetchedThisSession(storeId, 'bankAccounts') &&
          !isStoreChannelCacheFresh('bankAccounts', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchBankAccountsFromCloud(storeId)
            .then((cloudBanks) => {
              if (cancelled) return;
              if (cloudBanks && cloudBanks.length > 0) {
                setBankAccounts((prev) => mergeByTimestampList(prev, cloudBanks, 'updatedAt'));
              }
            })
            .catch(handleQuotaOrWarn);
        }
      } else if (activeTab === 'expenses') {
        const actor = currentUserRef.current;
        const canLoadExpenses =
          isShopOwner ||
          canViewAllExpensesPermission(actor) ||
          canViewOwnExpensesPermission(actor);
        if (
          canLoadExpenses &&
          !hasLocalCacheMarker(storeId, 'expenses') &&
          !hasFetchedThisSession(storeId, 'expenses') &&
          !isStoreChannelCacheFresh('expenses', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchExpensesFromCloud(storeId)
            .then((cloudExpenses) => {
              if (cancelled || !cloudExpenses || cloudExpenses.length === 0) return;
              const { merged } = mergeRecordsWithConflictDetection<Expense>({
                recordType: 'expense',
                localRecords: expensesRef.current,
                incomingRecords: cloudExpenses,
                pendingMap: getPendingRecordMap<Expense>('expense'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Expenses Sync',
              });
              merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
              expensesRef.current = merged;
              setExpenses(merged);
            })
            .catch(handleQuotaOrWarn);
        }
      } else if (activeTab === 'contacts') {
        if (
          !hasFetchedThisSession(storeId, 'customers') &&
          !hasLocalCacheMarker(storeId, 'customers') &&
          !isStoreChannelCacheFresh('customers', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchCustomersFromCloud(storeId)
            .then((cloudCustomers) => {
              if (cancelled || !cloudCustomers || cloudCustomers.length === 0) return;
              const { merged } = mergeRecordsWithConflictDetection<Customer>({
                recordType: 'customer',
                localRecords: customersRef.current,
                incomingRecords: cloudCustomers,
                pendingMap: getPendingRecordMap<Customer>('customer'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Customers Sync',
              });
              if (merged.length > 0 && merged.length >= customersRef.current.length) {
                customersRef.current = merged;
                setCustomers(merged);
                safeSetJSON('retail_pos_customers', merged);
                for (const scope of resolveLocalStorageScopesForCloud(storeId)) {
                  saveToIDB(resolveTenantStorageKey('retail_pos_customers', scope), merged).catch(() => {});
                }
              }
            })
            .catch(handleQuotaOrWarn);
        }
        if (
          !hasFetchedThisSession(storeId, 'suppliers') &&
          !hasLocalCacheMarker(storeId, 'suppliers') &&
          !isStoreChannelCacheFresh('suppliers', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchSuppliersFromCloud(storeId)
            .then((cloudSuppliers) => {
              if (cancelled || !cloudSuppliers || cloudSuppliers.length === 0) return;
              const { merged } = mergeRecordsWithConflictDetection<Supplier>({
                recordType: 'supplier',
                localRecords: suppliersRef.current,
                incomingRecords: cloudSuppliers,
                pendingMap: getPendingRecordMap<Supplier>('supplier'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Suppliers Sync',
              });
              if (merged.length > 0 && merged.length >= suppliersRef.current.length) {
                suppliersRef.current = merged;
                setSuppliers(merged);
                safeSetJSON('retail_pos_suppliers', merged);
                for (const scope of resolveLocalStorageScopesForCloud(storeId)) {
                  saveToIDB(resolveTenantStorageKey('retail_pos_suppliers', scope), merged).catch(() => {});
                }
              }
            })
            .catch(handleQuotaOrWarn);
        }
        if (
          !hasLocalCacheMarker(storeId, 'secondary_customer_ledgers') &&
          !hasFetchedThisSession(storeId, 'secondary_customer_ledgers')
        ) {
          fetchSecondaryCustomerLedgersFromCloud(storeId)
            .then(({ deposits, complaints, returns }) => {
              if (cancelled) return;
              if (deposits && deposits.length > 0) {
                setCustomerDeposits((prev) => mergeByTimestampList(prev, deposits, 'date'));
              }
              if (complaints && complaints.length > 0) {
                setCustomerComplaints((prev) => mergeByTimestampList(prev, complaints, 'createdAt'));
              }
              if (returns && returns.length > 0) {
                setCustomerReturns((prev) => mergeByTimestampList(prev, returns, 'date'));
              }
            })
            .catch(handleQuotaOrWarn);
        }
      } else if (activeTab === 'settings' || activeTab === 'attendance') {
        if (
          !hasLocalCacheMarker(storeId, 'store_master_pin') &&
          !hasFetchedThisSession(storeId, 'store_master_pin') &&
          !isStoreChannelCacheFresh('store_master_pin', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchStoreMasterPinOnce(storeId)
            .then((res) => {
              if (cancelled || !res) return;
              const cleanIncoming = (res.masterPin || '').trim();
              if (cleanIncoming) {
                setMasterPin(cleanIncoming);
                safeSetJSON('retail_pos_master_pin', cleanIncoming);
                safeSetJSON('rofani_app_pin', cleanIncoming);
              }
              if (Array.isArray(res.workers) && res.workers.length > 0) {
                const { merged } = mergeRecordsWithConflictDetection<User>({
                  recordType: 'user',
                  localRecords: allUsersRef.current,
                  incomingRecords: res.workers,
                  pendingMap: getPendingRecordMap<User>('user'),
                  resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                  sourceLabel: 'Page-Open Store Workers Sync',
                });
                if (haveUserListsChanged(allUsersRef.current, merged)) {
                  allUsersRef.current = merged;
                  setAllUsers(merged);
                  cacheTenantArrayLocally('retail_pos_users', storeId, merged, 'users');
                }
                reconcileActiveWorkerWithRosterRef.current(merged);
              }
            })
            .catch(handleQuotaOrWarn);
        }
        if (
          !hasLocalCacheMarker(storeId, 'users') &&
          !hasFetchedThisSession(storeId, 'users') &&
          !isStoreChannelCacheFresh('users', storeId, TWO_HOURS_CACHE_TTL_MS)
        ) {
          fetchUsersFromCloud(storeId)
            .then((incomingRemoteUsers) => {
              if (cancelled || !incomingRemoteUsers || incomingRemoteUsers.length === 0) return;
              const { merged, conflicts } = mergeRecordsWithConflictDetection<User>({
                recordType: 'user',
                localRecords: allUsersRef.current,
                incomingRecords: incomingRemoteUsers,
                pendingMap: getPendingRecordMap<User>('user'),
                resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                sourceLabel: 'Page-Open Staff Sync',
              });
              if (haveUserListsChanged(allUsersRef.current, merged)) {
                allUsersRef.current = merged;
                setAllUsers(merged);
              }
              reconcileActiveWorkerWithRosterRef.current(merged);
              if (conflicts.length > 0) {
                enqueueSyncConflicts(conflicts, true);
              }
            })
            .catch(handleQuotaOrWarn);
        }
        if (activeTab === 'settings') {
          if (!hasLocalCacheMarker(storeId, 'recycleBin') && !hasFetchedThisSession(storeId, 'recycleBin')) {
            fetchRecycleBinFromCloud(storeId)
              .then((cloudBin) => {
                if (cancelled || !cloudBin?.length) return;
                const nowMs = Date.now();
                const activeCloudBin = cloudBin.filter((e) => {
                  const expMs = Date.parse(e.expiresAt || '');
                  return !Number.isFinite(expMs) || expMs > nowMs;
                });
                if (activeCloudBin.length > 0) {
                  setRecycleBin((prev) => mergeByTimestampList(prev, activeCloudBin, 'deletedAt'));
                }
              })
              .catch(() => {});
          }
          if (
            !hasLocalCacheMarker(storeId, 'closedFinancialYears') &&
            !hasFetchedThisSession(storeId, 'closedFinancialYears')
          ) {
            fetchClosedFinancialYearsFromCloud(storeId)
              .then((cloudYears) => {
                if (cancelled || !cloudYears?.length) return;
                setClosedFinancialYears((prev) => mergeByTimestampList(prev, cloudYears, 'closedAt'));
              })
              .catch(() => {});
          }
        }
      }
    };

    void runPageOpenLoad();

    return () => {
      cancelled = true;
    };
  }, [activeTab, topLevelCloudListenerStoreId, isNetworkOnlineForListeners, isIdbProductsHydrated, isShopOwner]);

  // One-shot startup/reload worker session permission refresh for active staff devices
  useEffect(() => {
    if (
      !isCloudAuthReady ||
      isClientDemoMode ||
      isCloudQuotaExceeded ||
      !activeMasterPinSyncStoreId ||
      (!isStaffInviteModeActive && !staffPinSession)
    ) {
      return;
    }
    const targetWorkerId = (staffPinSession?.workerId || currentUserRef.current?.id || '').trim();
    const targetWorkerEmail = (currentUserRef.current?.email || firebaseUser?.email || '').trim().toLowerCase();
    if ((!targetWorkerId || targetWorkerId === 'usr-guest') && !targetWorkerEmail) {
      return;
    }
    const refreshKey = `${activeMasterPinSyncStoreId}::${targetWorkerId || targetWorkerEmail}`;
    if (hasRefreshedActiveWorkerRef.current.has(refreshKey) || !canAttemptCloudRead()) {
      return;
    }
    hasRefreshedActiveWorkerRef.current.add(refreshKey);

    let cancelled = false;
    fetchSingleWorkerFromCloud(
      activeMasterPinSyncStoreId,
      targetWorkerId && targetWorkerId !== 'usr-guest' ? targetWorkerId : null,
      targetWorkerEmail || null
    )
      .then((freshWorker) => {
        if (cancelled || !freshWorker) return;
        const { merged } = mergeRecordsWithConflictDetection<User>({
          recordType: 'user',
          localRecords: allUsersRef.current,
          incomingRecords: [freshWorker],
          pendingMap: getPendingRecordMap<User>('user'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Staff Session Startup Sync',
        });
        if (haveUserListsChanged(allUsersRef.current, merged)) {
          allUsersRef.current = merged;
          setAllUsers(merged);
          cacheTenantArrayLocally('retail_pos_users', activeMasterPinSyncStoreId, merged, 'users');
        }
        reconcileActiveWorkerWithRoster(merged);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isCloudAuthReady,
    isClientDemoMode,
    isCloudQuotaExceeded,
    activeMasterPinSyncStoreId,
    isStaffInviteModeActive,
    staffPinSession,
    firebaseUser?.email,
    reconcileActiveWorkerWithRoster,
  ]);

  // Reconnect & app-resume worker permission refresh (throttled >= 30s, keeps IndexedDB queue and session intact)
  useEffect(() => {
    if (
      !isCloudAuthReady ||
      isClientDemoMode ||
      isCloudQuotaExceeded ||
      !activeMasterPinSyncStoreId ||
      (!isStaffInviteModeActive && !staffPinSession)
    ) {
      return;
    }

    let cancelled = false;
    let lastRefreshAt = 0;
    const MIN_REFRESH_INTERVAL_MS = 30_000;

    const refreshWorkerPermissions = () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!canAttemptCloudRead()) return;
      const now = Date.now();
      if (now - lastRefreshAt < MIN_REFRESH_INTERVAL_MS) return;

      const targetWorkerId = (staffPinSession?.workerId || currentUserRef.current?.id || '').trim();
      const targetWorkerEmail = (currentUserRef.current?.email || firebaseUser?.email || '').trim().toLowerCase();
      if ((!targetWorkerId || targetWorkerId === 'usr-guest') && !targetWorkerEmail) return;

      lastRefreshAt = now;
      const scopedWorkerId = targetWorkerId && targetWorkerId !== 'usr-guest' ? targetWorkerId : null;
      const scopedWorkerEmail = targetWorkerEmail || null;

      // Invalidate per-session cache only (never clears IndexedDB pending sale queues or logs out)
      invalidateSessionWorkerCache(activeMasterPinSyncStoreId, scopedWorkerId, scopedWorkerEmail);

      fetchSingleWorkerFromCloud(activeMasterPinSyncStoreId, scopedWorkerId, scopedWorkerEmail, {
        forceRefresh: true,
      })
        .then((freshWorker) => {
          if (cancelled || !freshWorker) return;
          const { merged } = mergeRecordsWithConflictDetection<User>({
            recordType: 'user',
            localRecords: allUsersRef.current,
            incomingRecords: [freshWorker],
            pendingMap: getPendingRecordMap<User>('user'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Staff Reconnect Permission Sync',
          });
          if (haveUserListsChanged(allUsersRef.current, merged)) {
            allUsersRef.current = merged;
            setAllUsers(merged);
            cacheTenantArrayLocally('retail_pos_users', activeMasterPinSyncStoreId, merged, 'users');
          }
          reconcileActiveWorkerWithRoster(merged);
        })
        .catch(() => {});

      // Respect 2-hour cache TTL on app resume / visibilitychange to prevent repeated 6-collection read waves
      // without wiping IndexedDB offline queues.
      void handleSyncDeltaFromCloudRef.current(false, {
        bypassCooldown: false,
        skipProducts: !activeMasterPinSyncStoreId,
        skipSettingsBundle: true,
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshWorkerPermissions();
      }
    };

    window.addEventListener('online', refreshWorkerPermissions);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('resume', refreshWorkerPermissions as EventListener);

    return () => {
      cancelled = true;
      window.removeEventListener('online', refreshWorkerPermissions);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('resume', refreshWorkerPermissions as EventListener);
    };
  }, [
    isCloudAuthReady,
    isClientDemoMode,
    isCloudQuotaExceeded,
    activeMasterPinSyncStoreId,
    isStaffInviteModeActive,
    staffPinSession,
    firebaseUser?.email,
    reconcileActiveWorkerWithRoster,
  ]);

  const t = (key: string): string => translate(activeLanguage || DEFAULT_APP_LANGUAGE, key);
  const appDir = getLanguageConfig(activeLanguage || DEFAULT_APP_LANGUAGE).dir;

  const pushActivityAlert = (
    severity: 'info' | 'warning' | 'danger',
    title: string,
    message: string,
    options?: { actionLabel?: string; onAction?: () => void }
  ) => {
    const id = `act-alert-${Date.now()}`;
    setActivityAlertBanner({
      id,
      severity,
      title,
      message,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    });
    setTimeout(() => {
      setActivityAlertBanner((curr) => (curr?.id === id ? null : curr));
    }, severity === 'info' ? 5500 : options?.onAction ? 16000 : 12000);
  };
  pushActivityAlertRef.current = pushActivityAlert;

  const openOwnerPinUnlockModal = useCallback(
    (targetTab?: AppTab, mode: 'temp_peek' | 'switch_owner' = 'temp_peek') => {
      setOwnerPinUnlockMode(mode);
      setPendingOwnerUnlockTab(targetTab || 'reports');
      setShowOwnerPinUnlockModal(true);
    },
    []
  );
  openOwnerPinUnlockRef.current = openOwnerPinUnlockModal;

  const handleOwnerPinUnlockAuthorized = useCallback(
    (authorizedBy?: User) => {
      const dest = pendingOwnerUnlockTab;
      setShowOwnerPinUnlockModal(false);
      setPendingOwnerUnlockTab(null);
      setActivityAlertBanner(null);

      // In temp_peek mode (triggered from a worker trying to open a restricted view),
      // unlock ONLY the requested tab in memory and preserve the signed-in worker identity!
      if (ownerPinUnlockMode === 'temp_peek') {
        if (dest && VALID_TABS.includes(dest)) {
          setTemporarilyUnlockedTabs((prev) => {
            const next = new Set(prev);
            next.add(dest as TabKey);
            return next;
          });
          setViewHistory((prev) => {
            const cur = activeTabRef.current;
            if (cur === dest) return prev;
            const nextHistory = prev[prev.length - 1] === cur ? prev : [...prev, cur];
            return nextHistory.slice(-20);
          });
          activeTabRef.current = dest;
          setRawActiveTab(dest);
        }
        const workerLabel = currentUserRef.current?.name || 'Worker';
        pushActivityAlert(
          'info',
          'Temporary Owner View Unlocked',
          `Verified Owner PIN for this view only. Signed-in worker remains ${workerLabel}.`
        );
        return;
      }

      // Explicit switch_owner mode (from Menu -> Switch to Owner PIN)
      setManualWorkerSessionActive(false);
      clearStaffPinSession();
      clearStaffInviteLockStoreId();
      clearPendingStaffInvite();
      setStaffPinSession(null);
      setStaffInviteLockStoreIdState(null);
      setPendingStaffInvite(null);
      setVerifiedStaffStoreId(null);

      const fallbackOwner =
        authorizedBy ||
        allUsersRef.current.find((u) => isShopOwnerRole(u) && u.status !== 'inactive');
      const elevatedOwner: User = {
        ...(fallbackOwner || currentUserRef.current),
        id: fallbackOwner?.id || 'usr-owner',
        name:
          (fallbackOwner?.name && fallbackOwner.name !== 'Store Account'
            ? fallbackOwner.name
            : '') ||
          firebaseUser?.displayName ||
          'Owner',
        email: fallbackOwner?.email || firebaseUser?.email || '',
        role: 'Admin',
        roles: ['Admin'],
        assignedRoles: ['Admin'],
        isAdmin: true,
        pin: fallbackOwner?.pin || masterPin || '',
        status: 'active',
        isActive: true,
      };

      currentUserRef.current = elevatedOwner;
      setCurrentUser(elevatedOwner);
      safeSetJSON('retail_pos_active_user', elevatedOwner);
      isShopOwnerRef.current = true;
      setIsTerminalLocked(false);
      setTemporarilyUnlockedTabs(new Set());

      if (dest && VALID_TABS.includes(dest)) {
        activeTabRef.current = dest;
        setRawActiveTab(dest);
      }
      pushActivityAlert('info', 'Owner Access Unlocked', `Switched to ${elevatedOwner.name} (Owner/Admin). Offline data preserved.`);
    },
    [firebaseUser?.displayName, firebaseUser?.email, masterPin, pendingOwnerUnlockTab, ownerPinUnlockMode]
  );

  // Inactivity Auto-Lock Listener (when enabled in Shop Controls)
  useEffect(() => {
    if (!shopControls.enableInactivityLock || isTerminalLocked) return;
    if (!isAuthorizedCloudUser(firebaseUser) && !allowOfflineOwnerMode) return;

    const timeoutMs = Math.max(1, shopControls.inactivityTimeoutMinutes || 5) * 60 * 1000;
    let idleTimer: number | undefined;

    const resetIdleTimer = () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setIsTerminalLocked(true);
      }, timeoutMs);
    };

    resetIdleTimer();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    return () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [
    shopControls.enableInactivityLock,
    shopControls.inactivityTimeoutMinutes,
    isTerminalLocked,
    firebaseUser,
    allowOfflineOwnerMode,
  ]);

  // 9:00 PM Daily Summary Auto-Prompt (triggers once per evening at/after 21:00 local time unless dismissed; Owner/Admin only)
  useEffect(() => {
    if (!isShopOwner || !shopControls.enable9PmDailySummary || isTerminalLocked) return;
    if (!isAuthorizedCloudUser(firebaseUser) && !allowOfflineOwnerMode) return;

    const checkEveningSummary = () => {
      const now = new Date();
      if (now.getHours() < 21) return;
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      const dismissKey = `rofani_9pm_dismissed_${resolvedSettingsStoreId}_${y}-${m}-${d}`;
      const alreadyDismissed = safeGetJSON<boolean>(dismissKey, false);
      if (!alreadyDismissed) {
        setShow9PmSummaryModal(true);
      }
    };

    checkEveningSummary();
    const handleEveningVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkEveningSummary();
      }
    };
    document.addEventListener('visibilitychange', handleEveningVisibility);
    return () => document.removeEventListener('visibilitychange', handleEveningVisibility);
  }, [
    isShopOwner,
    shopControls.enable9PmDailySummary,
    isTerminalLocked,
    resolvedSettingsStoreId,
    firebaseUser,
    allowOfflineOwnerMode,
  ]);

  // Local user cursor registration & helper (no automatic Firestore reads on boot; loaded on Settings/Attendance open)
  useEffect(() => {
    const activeUid = isOwnerAccount ? (effectiveCloudStoreId || firebaseUser?.uid) : effectiveCloudStoreId;
    if (!activeUid || !isIdbProductsHydrated) return;

    if (allUsersRef.current.length > 0) {
      markLocalCachePresent(activeUid, 'users');
      if (!getDeltaCursor(activeUid, 'users')) {
        const maxIso = computeMaxUpdatedAtIso(allUsersRef.current);
        if (maxIso) recordDeltaCursor(activeUid, 'users', maxIso);
      }
      // Do not rewrite the full workers/worker_emails collections merely on tab open.
      // Individual worker changes are already persisted by saveUserToCloud.
    }
  }, [firebaseUser?.uid, effectiveCloudStoreId, isIdbProductsHydrated, isOwnerAccount, isShopOwner, isStaffInviteModeActive, activeTab]);

  const mergeByTimestampList = useCallback(<T extends { id: string; updatedAt?: string }>(
    localList: T[],
    incomingList: T[],
    sortKey: keyof T
  ): T[] => {
    const map = new Map<string, T>();
    localList.forEach((item) => map.set(item.id, item));
    incomingList.forEach((remote) => {
      const existing = map.get(remote.id);
      if (!existing) {
        map.set(remote.id, remote);
      } else {
        const remoteMs = remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
        const localMs = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
        if (remoteMs >= localMs) {
          const remoteImg = (remote as any).imageUrl;
          const existingImg = (existing as any).imageUrl;
          if (
            ('imageUrl' in (existing as any) || 'imageUrl' in (remote as any)) &&
            !isValidPersistentImageUrl(remoteImg) &&
            isValidPersistentImageUrl(existingImg)
          ) {
            map.set(remote.id, { ...remote, imageUrl: existingImg });
          } else if (isTemporaryBlobUrl(remoteImg)) {
            map.set(remote.id, { ...remote, imageUrl: '' });
          } else {
            map.set(remote.id, remote);
          }
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const da = Date.parse(String(a[sortKey] || '')) || 0;
      const db = Date.parse(String(b[sortKey] || '')) || 0;
      return db - da;
    });
  }, []);

  const syncInFlightPromiseRef = useRef<Promise<SyncRetryResult> | null>(null);
  const lastQueueRetryAtRef = useRef<number>(0);
  const [autoSyncToast, setAutoSyncToast] = useState<string | null>(null);
  const autoSyncToastTimerRef = useRef<number | null>(null);
  const pendingAutoSyncItemsRef = useRef<Map<string, PendingSyncItem>>(new Map());
  const autoSyncDebounceTimerRef = useRef<number | null>(null);
  const autoSyncStoreIdRef = useRef<string | undefined>(undefined);
  const autoSyncDemoModeRef = useRef<boolean>(false);
  autoSyncStoreIdRef.current =
    effectiveCloudStoreId || primaryCloudStoreId || staffPinSession?.storeId || undefined;
  autoSyncDemoModeRef.current = isClientDemoMode;

  const showAutoSyncToast = useCallback((message = 'Saved & synced') => {
    setAutoSyncToast(message);
    if (autoSyncToastTimerRef.current) {
      window.clearTimeout(autoSyncToastTimerRef.current);
    }
    autoSyncToastTimerRef.current = window.setTimeout(() => {
      setAutoSyncToast(null);
      autoSyncToastTimerRef.current = null;
    }, 2000);
  }, []);

  // Quiet single-item debounced background auto-sync (online only):
  // Uploads ONLY the exact changed doc(s) after 3.5s, skips bulk loops (>3 items),
  // never auto-retries failed items, removes succeeded items immediately from IndexedDB,
  // and shows a brief 2-second "Saved & synced" toast.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const runQuietSingleItemAutoSync = async () => {
      autoSyncDebounceTimerRef.current = null;
      const queuedMap = pendingAutoSyncItemsRef.current;
      if (queuedMap.size === 0) return;

      const snapshot = Array.from(queuedMap.values());
      queuedMap.clear();

      if (snapshot.length > 3) return;
      if (autoSyncDemoModeRef.current) return;
      if (getIsQuotaExceeded()) return;
      if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      if (!isCloudSessionAuthenticated(auth.currentUser)) return;
      if (syncInFlightPromiseRef.current) return;

      // Filter strictly to items still present in queue, not failed previously, and allowed for current role
      const currentQueueIds = new Set(getPendingSyncQueue().map((it) => it.id));
      const candidates = snapshot.filter((it) => {
        if (!currentQueueIds.has(it.id)) return false;
        if (hasSyncItemFailed(it.id)) return false;
        if (!isShopOwnerRef.current && isOwnerOnlyPendingSyncItem(it)) return false;
        return true;
      });
      if (candidates.length === 0) return;

      const fallbackStoreId = autoSyncStoreIdRef.current;
      try {
        const batchRes = await commitQueuedSyncBatchToCloud(candidates, fallbackStoreId, {
          isOwnerOrAdmin: isShopOwnerRef.current,
        });

        if (batchRes.committedIds.length > 0) {
          removePendingSyncItemsBatch(batchRes.committedIds);
          clearSyncItemFailures(batchRes.committedIds);
        }

        const failedOrSkippedIds = [
          ...(batchRes.failedIds || []),
          ...(batchRes.skippedIds || []),
        ];

        if (failedOrSkippedIds.length > 0 || batchRes.errorMessage) {
          const toMark =
            failedOrSkippedIds.length > 0
              ? failedOrSkippedIds
              : candidates
                  .map((c) => c.id)
                  .filter((id) => !batchRes.committedIds.includes(id));
          markSyncItemsFailed(toMark);
          const errMsg = batchRes.errorMessage || 'Upload failed — tap Sync Now to retry.';
          if (isQuotaExceededError(errMsg) || getIsQuotaExceeded()) {
            markQuotaExceeded();
            recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
            setIsCloudQuotaExceeded(true);
            setCloudSyncStatus('quota_exceeded');
          } else {
            const lower = errMsg.toLowerCase();
            const isNet =
              !getIsOnline() ||
              lower.includes('network') ||
              lower.includes('offline') ||
              lower.includes('unavailable') ||
              lower.includes('timeout') ||
              lower.includes('timed out') ||
              lower.includes('failed to fetch');
            recordAutoSyncFailure(isNet ? 'network' : 'other', errMsg);
            setCloudSyncStatus(isNet ? 'offline' : 'error');
          }
          addSyncHistoryEntry({
            operation: 'queue_flush',
            status: batchRes.committedIds.length > 0 ? 'partial' : 'failed',
            syncedCount: batchRes.opsCommitted || batchRes.committedIds.length,
            failedCount: Math.max(toMark.length, 1),
            summary: `Background auto-sync paused (${toMark.length} record${toMark.length === 1 ? '' : 's'} waiting for manual Sync Now)`,
            errorDetails: errMsg,
          });
          return;
        }

        if (batchRes.committedIds.length > 0) {
          if (getPendingSyncCount() === 0) {
            clearAllSyncItemFailures();
            resetSyncBackoffState();
          }
          setLastSyncedTime(new Date().toLocaleTimeString());
          setCloudSyncStatus('synced');
          addSyncHistoryEntry({
            operation: 'queue_flush',
            status: 'success',
            syncedCount: batchRes.opsCommitted || batchRes.committedIds.length,
            failedCount: 0,
            summary: `Auto-synced ${batchRes.opsCommitted || batchRes.committedIds.length} change${(batchRes.opsCommitted || batchRes.committedIds.length) === 1 ? '' : 's'} quietly`,
          });
          showAutoSyncToast('Saved & synced');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        markSyncItemsFailed(candidates.map((c) => c.id));
        if (isQuotaExceededError(err)) {
          markQuotaExceeded();
          recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
          setIsCloudQuotaExceeded(true);
          setCloudSyncStatus('quota_exceeded');
        } else {
          const isNet = typeof navigator !== 'undefined' && !navigator.onLine;
          recordAutoSyncFailure(isNet ? 'network' : 'other', msg);
          setCloudSyncStatus(isNet ? 'offline' : 'error');
        }
      }
    };

    const handleItemEnqueued = (ev: Event) => {
      const item = (ev as CustomEvent<{ item?: PendingSyncItem }>)?.detail?.item;
      if (!item || !item.id) return;
      if (autoSyncDemoModeRef.current) return;
      if (getIsQuotaExceeded()) return;
      if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      if (hasSyncItemFailed(item.id)) return;
      if (!isShopOwnerRef.current && isOwnerOnlyPendingSyncItem(item)) return;

      pendingAutoSyncItemsRef.current.set(item.id, item);

      // Guard against bulk loops (e.g. category rename touching 10+ items at once):
      // cancel background auto-sync so user uploads once manually via Sync Now.
      if (pendingAutoSyncItemsRef.current.size > 3) {
        if (autoSyncDebounceTimerRef.current) {
          window.clearTimeout(autoSyncDebounceTimerRef.current);
          autoSyncDebounceTimerRef.current = null;
        }
        pendingAutoSyncItemsRef.current.clear();
        return;
      }

      if (autoSyncDebounceTimerRef.current) {
        window.clearTimeout(autoSyncDebounceTimerRef.current);
      }
      autoSyncDebounceTimerRef.current = window.setTimeout(() => {
        void runQuietSingleItemAutoSync();
      }, SINGLE_ITEM_AUTO_SYNC_DEBOUNCE_MS);
    };

    window.addEventListener(QUEUE_ITEM_ENQUEUED_EVENT, handleItemEnqueued);
    return () => {
      window.removeEventListener(QUEUE_ITEM_ENQUEUED_EVENT, handleItemEnqueued);
      if (autoSyncDebounceTimerRef.current) {
        window.clearTimeout(autoSyncDebounceTimerRef.current);
        autoSyncDebounceTimerRef.current = null;
      }
      if (autoSyncToastTimerRef.current) {
        window.clearTimeout(autoSyncToastTimerRef.current);
        autoSyncToastTimerRef.current = null;
      }
    };
  }, [showAutoSyncToast]);

  // Offline and bidirectional cloud sync handler — strictly manual-only (runs once ONLY when user presses Sync)
  const syncPendingQueueToCloud = useCallback(
    (options?: { manual?: boolean; isReconnect?: boolean; bypassCooldown?: boolean }): Promise<SyncRetryResult> => {
      if (!options?.manual) {
        return Promise.resolve({
          syncedCount: 0,
          remainingCount: getPendingSyncCount(),
          errorMessage: 'Tap Sync whenever you want to upload queued records.',
        });
      }

      if (syncInFlightPromiseRef.current) {
        return syncInFlightPromiseRef.current;
      }

      const nowRetryMs = Date.now();
      const sinceLastRetryMs = nowRetryMs - lastQueueRetryAtRef.current;
      if (
        !options?.bypassCooldown &&
        lastQueueRetryAtRef.current > 0 &&
        sinceLastRetryMs < MANUAL_RETRY_COOLDOWN_MS
      ) {
        const waitSec = Math.max(1, Math.ceil((MANUAL_RETRY_COOLDOWN_MS - sinceLastRetryMs) / 1000));
        return Promise.resolve({
          syncedCount: 0,
          remainingCount: getPendingSyncCount(),
          errorMessage: `Please wait ${waitSec}s before retrying pending syncs.`,
        });
      }
      lastQueueRetryAtRef.current = nowRetryMs;
      if (autoSyncDebounceTimerRef.current) {
        window.clearTimeout(autoSyncDebounceTimerRef.current);
        autoSyncDebounceTimerRef.current = null;
      }
      pendingAutoSyncItemsRef.current.clear();

      const runSync = async (): Promise<SyncRetryResult> => {
        const initialQueue = getPendingSyncQueue();
        if (getIsQuotaExceeded()) {
          const errMsg =
            'Cloud Firestore daily free quota reached. Operating safely in Local Cache Mode.';
          recordAutoSyncFailure('quota', errMsg);
          setIsCloudQuotaExceeded(true);
          setCloudSyncStatus('quota_exceeded');
          return {
            syncedCount: 0,
            remainingCount: initialQueue.length,
            errorMessage: errMsg,
          };
        }
        if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          setCloudSyncStatus('offline');
          const errMsg = 'Device is offline. Connect to Wi-Fi or mobile data and try again.';
          if (!options?.manual && initialQueue.length > 0) {
            recordAutoSyncFailure('network', errMsg);
          }
          if (initialQueue.length > 0) {
            addSyncHistoryEntry({
              operation: 'queue_flush',
              status: 'failed',
              syncedCount: 0,
              failedCount: initialQueue.length,
              summary: `Queue sync paused (${initialQueue.length} queued record${initialQueue.length === 1 ? '' : 's'})`,
              errorDetails: errMsg,
            });
          }
          return {
            syncedCount: 0,
            remainingCount: initialQueue.length,
            errorMessage: errMsg,
          };
        }
        const activePinSession = getStaffPinSession();
        let pinSessionAuthErrorMsg: string | undefined;
        if (
          !isAuthorizedCloudUser(auth.currentUser) &&
          activePinSession?.storeId
        ) {
          const regRes = await registerPinStaffSessionInCloud(
            activePinSession.storeId,
            activePinSession,
            { signedInAt: activePinSession.signedInAt }
          ).catch((err) => ({
            authenticated: false,
            errorCode: 'session_register_failed',
            errorMessage: err instanceof Error ? err.message : String(err),
          }));
          if (!regRes.authenticated && regRes.errorMessage) {
            pinSessionAuthErrorMsg = regRes.errorMessage;
          }
        }

        if (!isCloudSessionAuthenticated(auth.currentUser)) {
          setCloudSyncStatus('offline');
          const errMsg =
            pinSessionAuthErrorMsg ||
            'Sign in with your verified Google account or Staff PIN session to sync queued records.';
          if (!options?.manual && initialQueue.length > 0) {
            recordAutoSyncFailure('other', errMsg);
          }
          if (initialQueue.length > 0) {
            addSyncHistoryEntry({
              operation: 'queue_flush',
              status: 'failed',
              syncedCount: 0,
              failedCount: initialQueue.length,
              summary: `Queue sync blocked — authentication required (${initialQueue.length} queued)`,
              errorDetails: errMsg,
            });
          }
          return {
            syncedCount: 0,
            remainingCount: initialQueue.length,
            errorMessage: errMsg,
          };
        }

        setCloudSyncStatus('syncing');
        let hadError = false;
        let syncedCount = 0;
        let lastErrorMessage: string | undefined;

        try {
          // 1. Flush pending offline/manual changes in ONE batch (auto-isolates unauthorized items one-by-one if needed)
          const fallbackStoreId =
            effectiveCloudStoreId || primaryCloudStoreId || activePinSession?.storeId || undefined;
          const chronologicalQueue = [...initialQueue].reverse();
          const batchRes = await commitQueuedSyncBatchToCloud(chronologicalQueue, fallbackStoreId, {
            isOwnerOrAdmin: isShopOwnerRef.current,
          });

          if (batchRes.committedIds.length > 0) {
            removePendingSyncItemsBatch(batchRes.committedIds);
            clearSyncItemFailures(batchRes.committedIds);
            syncedCount = batchRes.opsCommitted || batchRes.committedIds.length;
          }
          const skippedCount = batchRes.skippedIds?.length || 0;
          const skippedTypes = Array.from(
            new Set((batchRes.skippedDetails || []).map((s) => s.type))
          );
          const skippedSummary =
            skippedCount > 0
              ? `Skipped ${skippedCount} restricted item${skippedCount === 1 ? '' : 's'} (${skippedTypes.join(', ')} — Owner/Admin access required). Valid sales uploaded cleanly.`
              : undefined;

          if (batchRes.failedIds.length > 0 || batchRes.errorMessage) {
            if (batchRes.failedIds.length > 0) {
              markSyncItemsFailed(batchRes.failedIds);
            }
            if (batchRes.skippedIds?.length) {
              markSyncItemsFailed(batchRes.skippedIds);
            }
            const errMsg = batchRes.errorMessage || 'Could not reach Cloud Firestore.';
            if (isQuotaExceededError(errMsg) || getIsQuotaExceeded()) {
              markQuotaExceeded();
              recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
              setIsCloudQuotaExceeded(true);
              setCloudSyncStatus('quota_exceeded');
              return {
                syncedCount,
                remainingCount: getPendingSyncCount(),
                errorMessage: 'Cloud Firestore daily free quota limit reached.',
              };
            }
            const lower = errMsg.toLowerCase();
            const isNetworkErr =
              !getIsOnline() ||
              (typeof navigator !== 'undefined' && !navigator.onLine) ||
              lower.includes('network') ||
              lower.includes('offline') ||
              lower.includes('unavailable') ||
              lower.includes('timeout') ||
              lower.includes('timed out') ||
              lower.includes('failed to fetch') ||
              lower.includes('aborted');
            recordAutoSyncFailure(isNetworkErr ? 'network' : 'other', errMsg);
            hadError = true;
            lastErrorMessage = errMsg;
            console.warn('[Sync Queue] Batched sync paused after failure:', errMsg);
          } else if (skippedCount > 0) {
            markSyncItemsFailed(batchRes.skippedIds || []);
          }

          // Preserve Local Sales State without re-uploading 100 sales on every routine queue flush
          const existingLocalSales = safeGetJSON<Transaction[]>('retail_pos_transactions', transactionsRef.current);
          if (haveTransactionListsChanged(transactionsRef.current, existingLocalSales)) {
            setTransactions(existingLocalSales);
          }

          const remainingCount = getPendingSyncCount();
          if (hadError || (remainingCount > 0 && skippedCount === 0)) {
            setCloudSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
            addSyncHistoryEntry({
              operation: 'queue_flush',
              status: syncedCount > 0 ? 'partial' : 'failed',
              syncedCount,
              failedCount: Math.max(remainingCount, 1),
              summary:
                syncedCount > 0
                  ? `Synced ${syncedCount} queued record(s); ${remainingCount} remaining`
                  : `Paused after failure (${remainingCount} record(s) safe locally)`,
              errorDetails: lastErrorMessage || 'Could not reach Cloud Firestore.',
            });
          } else if (skippedCount > 0) {
            resetSyncBackoffState();
            setLastSyncedTime(new Date().toLocaleTimeString());
            setCloudSyncStatus(syncedCount > 0 ? 'synced' : 'error');
            addSyncHistoryEntry({
              operation: 'queue_flush',
              status: syncedCount > 0 ? 'partial' : 'failed',
              syncedCount,
              failedCount: skippedCount,
              summary:
                syncedCount > 0
                  ? `Uploaded ${syncedCount} valid record(s); skipped ${skippedCount} restricted item(s)`
                  : `Skipped ${skippedCount} restricted item(s) requiring Owner/Admin access`,
              errorDetails: skippedSummary,
            });
          } else {
            clearAllSyncItemFailures();
            resetSyncBackoffState();
            if (syncedCount > 0) {
              clearQuotaExceeded();
              setIsCloudQuotaExceeded(false);
            }
            setLastSyncedTime(new Date().toLocaleTimeString());
            setCloudSyncStatus('synced');
            if (syncedCount > 0 || initialQueue.length > 0) {
              addSyncHistoryEntry({
                operation: 'queue_flush',
                status: 'success',
                syncedCount,
                failedCount: 0,
                summary:
                  syncedCount > 0
                    ? `Uploaded ${syncedCount} queued offline record${syncedCount === 1 ? '' : 's'} to Cloud Firestore`
                    : 'Verified offline queue in sync with Cloud Firestore',
              });
            }
          }

          return {
            syncedCount,
            remainingCount,
            skippedCount,
            skippedIds: batchRes.skippedIds,
            skippedSummary,
            errorMessage: lastErrorMessage,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota limit reached.');
            setIsCloudQuotaExceeded(true);
            setCloudSyncStatus('quota_exceeded');
          } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
            recordAutoSyncFailure('network', msg);
            setCloudSyncStatus('offline');
          } else {
            recordAutoSyncFailure('other', msg);
            setCloudSyncStatus('error');
          }
          addSyncHistoryEntry({
            operation: 'queue_flush',
            status: syncedCount > 0 ? 'partial' : 'failed',
            syncedCount,
            failedCount: Math.max(getPendingSyncCount(), 1),
            summary: 'Cloud queue sync paused after unexpected error',
            errorDetails: msg,
          });
          console.warn('[Sync Queue] Unexpected sync failure:', err);
          return {
            syncedCount,
            remainingCount: getPendingSyncCount(),
            errorMessage: msg,
          };
        }
      };

      const promise = runSync().finally(() => {
        syncInFlightPromiseRef.current = null;
      });
      syncInFlightPromiseRef.current = promise;
      return promise;
    },
    []
  );

  // Automatically establish Firebase Anonymous Auth & register PIN staff session on launch/reload
  useEffect(() => {
    if (isClientDemoMode || !isFirebaseAuthReady || !staffPinSession?.storeId) return;
    if (!getIsOnline() || getIsQuotaExceeded()) return;
    if (isAuthorizedCloudUser(auth.currentUser)) return;

    let cancelled = false;
    registerPinStaffSessionInCloud(staffPinSession.storeId, staffPinSession, {
      signedInAt: staffPinSession.signedInAt,
    })
      .then((res) => {
        if (cancelled) return;
        if (!res.authenticated && res.errorCode === 'auth/operation-not-allowed') {
          pushActivityAlert(
            'warning',
            'Cloud Sync Setup Needed',
            'Enable Anonymous sign-in in Firebase Console (Authentication -> Sign-in method) so PIN workers can sync sales.'
          );
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isClientDemoMode, isFirebaseAuthReady, staffPinSession?.storeId, staffPinSession?.workerId, firebaseUser?.uid]);

  // Pull from Cloud Firestore handler:
  // - Default: incremental delta sync (updatedAt > lastSyncAt) so reloading/pulling never burns full-catalog reads.
  // - Explicit { fullRebuild: true }: only invoked by the "Full Re-Sync" button in Settings / Cloud Sync.
  const handlePullFromCloud = async (options?: { fullRebuild?: boolean }) => {
    const isFullRebuild = Boolean(options?.fullRebuild);
    if (pullInFlightRef.current) {
      throw new Error('A cloud sync is already in progress. Please wait a moment.');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudSyncStatus('offline');
      throw new Error('Device is offline. Please reconnect to internet and try pulling again.');
    }
    if (!isCloudSessionAuthenticated(auth.currentUser)) {
      setCloudSyncStatus('offline');
      throw new Error('Sign in with your verified Google account or Staff PIN first before pulling from Cloud Firestore.');
    }

    const nowPullMs = Date.now();
    if (
      !isFullRebuild &&
      lastManualRefreshAtRef.current > 0 &&
      nowPullMs - lastManualRefreshAtRef.current < MANUAL_SYNC_COOLDOWN_MS
    ) {
      const waitSec = Math.max(1, Math.ceil((MANUAL_SYNC_COOLDOWN_MS - (nowPullMs - lastManualRefreshAtRef.current)) / 1000));
      throw new Error(`Please wait ${waitSec}s before pulling from Cloud again.`);
    }

    pullInFlightRef.current = true;
    lastManualRefreshAtRef.current = nowPullMs;
    setCloudSyncStatus('syncing');
    try {
      // 1. Always record a complete local rollback snapshot (products, sales, expenses, customers, staff)
      //    and protect the largest master backup BEFORE attempting any cloud pull.
      const localProductsSnapshot = productsRef.current || [];
      const localSalesSnapshot = transactionsRef.current || [];
      const localCustomersSnapshot = customersRef.current || [];
      const localSuppliersSnapshot = suppliersRef.current || [];
      const localExpensesSnapshot = expensesRef.current || [];
      const localStaffSnapshot = allUsersRef.current || [];
      const localRecordCount =
        localProductsSnapshot.length +
        localSalesSnapshot.length +
        localCustomersSnapshot.length +
        localExpensesSnapshot.length +
        localStaffSnapshot.length;

      try {
        if (localRecordCount > 0 || localSuppliersSnapshot.length > 0) {
          protectLargestBackup(
            localProductsSnapshot,
            localSalesSnapshot,
            localCustomersSnapshot,
            localSuppliersSnapshot,
            localExpensesSnapshot,
            localStaffSnapshot
          );
          const prePullSnapshot = {
            timestamp: Date.now(),
            storeId: effectiveCloudStoreId || activeStoreIdRef.current || 'default',
            productsCount: localProductsSnapshot.length,
            salesCount: localSalesSnapshot.length,
            expensesCount: localExpensesSnapshot.length,
            customersCount: localCustomersSnapshot.length,
            staffCount: localStaffSnapshot.length,
            products: localProductsSnapshot,
            sales: localSalesSnapshot,
            transactions: localSalesSnapshot,
            expenses: localExpensesSnapshot,
            customers: localCustomersSnapshot,
            staff: localStaffSnapshot,
            allUsers: localStaffSnapshot,
            suppliers: localSuppliersSnapshot,
          };
          safeSetJSON('rofani_pos_pre_pull_backup', prePullSnapshot);
          saveToIDB(resolveTenantStorageKey('rofani_pos_pre_pull_backup'), prePullSnapshot).catch(() => {});
        }
      } catch {}

      const targetPullStoreId = effectiveCloudStoreId || undefined;
      if (targetPullStoreId) {
        await hydrateSyncMetaFromIDB(targetPullStoreId);
      }

      // Only clear cache metadata on explicit Full Re-Sync; otherwise preserve lastSyncAt cursors
      // so normal pulls run strictly incremental delta-only (0-few reads instead of 800+).
      if (isFullRebuild) {
        invalidateStoreSyncCache(targetPullStoreId);
      }

      // 2. Fetch delta/bounded collections from Cloud Firestore, tracking per-collection failures cleanly
      let failedCollections = 0;
      let quotaErrorHit = false;
      let lastFetchError: any = null;
      const collectionFailed = {
        products: false,
        transactions: false,
        customers: false,
        suppliers: false,
        expenses: false,
        users: false,
      };
      const trackFetch = <T,>(
        key: keyof typeof collectionFailed,
        promise: Promise<T[]>
      ): Promise<T[]> =>
        promise.catch((err) => {
          collectionFailed[key] = true;
          failedCollections += 1;
          lastFetchError = err;
          if (isQuotaExceededError(err)) {
            quotaErrorHit = true;
          }
          return [];
        });

      const productPullOpts = isFullRebuild
        ? { forceRefresh: true, fullRebuild: true, bypassQuotaLock: true }
        : { forceRefresh: false, fullRebuild: false, bypassQuotaLock: false };
      const pullFetchOpts = isFullRebuild
        ? { forceRefresh: true, fullRebuild: true, bypassQuotaLock: true }
        : { forceRefresh: false, fullRebuild: false, bypassQuotaLock: false };
      const activePullActor = currentUserRef.current;
      const allowSalesPull =
        isShopOwnerRef.current ||
        canViewAllSalesPermission(activePullActor) ||
        canViewTodaySalesPermission(activePullActor);
      const allowExpensesPull =
        isShopOwnerRef.current ||
        canViewAllExpensesPermission(activePullActor) ||
        canViewOwnExpensesPermission(activePullActor);
      const allowCashPull =
        isShopOwnerRef.current ||
        canViewBankAndTillStatementPermission(activePullActor) ||
        allowSalesPull ||
        allowExpensesPull;
      const allowOwnerOnlyPull = isShopOwnerRef.current;
      const [
        cloudProducts,
        cloudSales,
        cloudCustomers,
        cloudSuppliers,
        cloudExpenses,
        cloudUsers,
        pulledSettingsBundle,
        pulledSecondaryLedgers,
        pulledInventoryLedgers,
        pulledPurchaseLedgers,
        pulledCashTransactions,
        pulledBankAccounts,
        pulledRecycleBin,
        pulledClosedYears,
      ] = await Promise.all([
        trackFetch('products', fetchProductsFromCloud(targetPullStoreId, productPullOpts)),
        allowSalesPull
          ? trackFetch(
              'transactions',
              fetchTransactionsFromCloud(targetPullStoreId, pullFetchOpts)
            )
          : Promise.resolve([] as Transaction[]),
        trackFetch('customers', fetchCustomersFromCloud(targetPullStoreId, pullFetchOpts)),
        trackFetch('suppliers', fetchSuppliersFromCloud(targetPullStoreId, pullFetchOpts)),
        allowExpensesPull
          ? trackFetch('expenses', fetchExpensesFromCloud(targetPullStoreId, pullFetchOpts))
          : Promise.resolve([] as Expense[]),
        trackFetch('users', fetchUsersFromCloud(targetPullStoreId, pullFetchOpts)),
        fetchStoreSettingsBundleFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
          if (isQuotaExceededError(err)) quotaErrorHit = true;
          return null;
        }),
        isFullRebuild
          ? fetchSecondaryCustomerLedgersFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild
          ? fetchInventoryLedgersFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild
          ? fetchPurchaseLedgersFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild && allowCashPull
          ? fetchCashTransactionsFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild && allowOwnerOnlyPull
          ? fetchBankAccountsFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild
          ? fetchRecycleBinFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
        isFullRebuild && allowOwnerOnlyPull
          ? fetchClosedFinancialYearsFromCloud(targetPullStoreId, pullFetchOpts).catch((err) => {
              if (isQuotaExceededError(err)) quotaErrorHit = true;
              return null;
            })
          : Promise.resolve(null),
      ]);

      if (failedCollections === 6 && lastFetchError) {
        throw lastFetchError;
      }

      const totalPulled =
        cloudProducts.length +
        cloudSales.length +
        cloudCustomers.length +
        cloudSuppliers.length +
        cloudExpenses.length +
        cloudUsers.length;

      if (quotaErrorHit && totalPulled === 0) {
        throw (
          lastFetchError ||
          new Error('Cloud Firestore daily quota reached. Serving from Local Cache Mode.')
        );
      }

      // Block empty or failed cloud pull from touching or reducing local records
      if (totalPulled === 0 && localRecordCount > 0) {
        if (failedCollections > 0 && lastFetchError) {
          throw lastFetchError;
        }
        setCloudSyncStatus('synced');
        setLastSyncedTime(new Date().toLocaleTimeString());
        addSyncHistoryEntry({
          operation: 'cloud_pull',
          status: 'partial',
          syncedCount: 0,
          failedCount: failedCollections,
          summary: `Blocked empty cloud pull — preserved ${localProductsSnapshot.length} products, ${localSalesSnapshot.length} sales, ${localExpensesSnapshot.length} expenses, ${localCustomersSnapshot.length} customers, and ${localStaffSnapshot.length} staff locally`,
        });
        return {
          productsCount: 0,
          salesCount: 0,
          customersCount: 0,
          suppliersCount: 0,
          expensesCount: 0,
          usersCount: 0,
        };
      }

      if (targetPullStoreId) {
        (
          [
            ['products', !collectionFailed.products && cloudProducts.length > 0],
            ['transactions', !collectionFailed.transactions && cloudSales.length > 0],
            ['customers', !collectionFailed.customers && cloudCustomers.length > 0],
            ['suppliers', !collectionFailed.suppliers && cloudSuppliers.length > 0],
            ['expenses', !collectionFailed.expenses && cloudExpenses.length > 0],
            ['users', !collectionFailed.users && cloudUsers.length > 0],
            ['settings_bundle', Boolean(pulledSettingsBundle)],
            ['secondary_customer_ledgers', Boolean(pulledSecondaryLedgers)],
            ['inventory_ledgers', Boolean(pulledInventoryLedgers)],
            ['purchase_ledgers', Boolean(pulledPurchaseLedgers)],
            ['cash_transactions', Array.isArray(pulledCashTransactions)],
            ['bankAccounts', Array.isArray(pulledBankAccounts)],
            ['recycleBin', Array.isArray(pulledRecycleBin)],
            ['closedFinancialYears', Array.isArray(pulledClosedYears)],
          ] as Array<[string, boolean]>
        ).forEach(([ch, ok]) => {
          if (ok) {
            markFetchedThisSession(targetPullStoreId, ch);
            markLocalCachePresent(targetPullStoreId, ch);
          }
        });
      }

      // Apply pulled settings bundle & secondary customer ledgers only when pull succeeded
      if (pulledSettingsBundle && targetPullStoreId) {
        if (pulledSettingsBundle.transaction) {
          saveTransactionSettingsLocal(normalizeTransactionSettings(pulledSettingsBundle.transaction), targetPullStoreId);
        }
        if (pulledSettingsBundle.shop_controls) {
          saveShopProtectionSettingsLocal(normalizeShopProtectionSettings(pulledSettingsBundle.shop_controls), targetPullStoreId);
        }
        if (pulledSettingsBundle.item) {
          saveItemSettingsLocal(normalizeItemSettings(pulledSettingsBundle.item), targetPullStoreId);
        }
        if (typeof pulledSettingsBundle.general?.language === 'string' && pulledSettingsBundle.general.language.trim()) {
          const normLang = normalizeLanguageCode(pulledSettingsBundle.general.language);
          saveStoreLanguageLocal(normLang, targetPullStoreId);
          setActiveLanguage(normLang);
        }
        if (typeof pulledSettingsBundle.general?.currency === 'string' && pulledSettingsBundle.general.currency.trim()) {
          const normCurr = normalizeCurrencyCode(pulledSettingsBundle.general.currency);
          saveStoreCurrencyLocal(normCurr, targetPullStoreId);
          setActiveCurrency(normCurr);
        }
        if (Array.isArray(pulledSettingsBundle.general?.expenseCategories) && pulledSettingsBundle.general.expenseCategories.length > 0) {
          const normExpCats = normalizeExpenseCategories(pulledSettingsBundle.general.expenseCategories);
          saveExpenseCategoriesLocal(normExpCats, targetPullStoreId);
          setStoreExpenseCategories(normExpCats);
        }
      }
      if (pulledSecondaryLedgers) {
        if (pulledSecondaryLedgers.deposits?.length > 0) {
          setCustomerDeposits((prev) => mergeByTimestampList(prev, pulledSecondaryLedgers.deposits, 'date'));
        }
        if (pulledSecondaryLedgers.complaints?.length > 0) {
          setCustomerComplaints((prev) => mergeByTimestampList(prev, pulledSecondaryLedgers.complaints, 'createdAt'));
        }
        if (pulledSecondaryLedgers.returns?.length > 0) {
          setCustomerReturns((prev) => mergeByTimestampList(prev, pulledSecondaryLedgers.returns, 'date'));
        }
      }
      if (pulledInventoryLedgers) {
        if (pulledInventoryLedgers.offers?.length > 0) {
          setOffers((prev) => mergeByTimestampList(prev, pulledInventoryLedgers.offers, 'updatedAt'));
        }
        if (pulledInventoryLedgers.stockAudits?.length > 0) {
          setStockAudits((prev) => mergeByTimestampList(prev, pulledInventoryLedgers.stockAudits, 'auditDate'));
        }
        if (pulledInventoryLedgers.badStockRecords?.length > 0) {
          setBadStockRecords((prev) => mergeByTimestampList(prev, pulledInventoryLedgers.badStockRecords, 'date'));
        }
      }
      if (pulledPurchaseLedgers) {
        if (pulledPurchaseLedgers.purchaseOrders?.length > 0) {
          setPurchaseOrders((prev) => mergeByTimestampList(prev, pulledPurchaseLedgers.purchaseOrders, 'updatedAt'));
        }
        if (pulledPurchaseLedgers.purchaseReturns?.length > 0) {
          setPurchaseReturns((prev) => mergeByTimestampList(prev, pulledPurchaseLedgers.purchaseReturns, 'updatedAt'));
        }
      }
      if (Array.isArray(pulledCashTransactions) && pulledCashTransactions.length > 0) {
        setCashTransactions((prev) => mergeByTimestampList(prev, pulledCashTransactions, 'date'));
      }
      if (Array.isArray(pulledBankAccounts) && pulledBankAccounts.length > 0) {
        setBankAccounts((prev) => mergeByTimestampList(prev, pulledBankAccounts, 'updatedAt'));
      }
      if (Array.isArray(pulledRecycleBin) && pulledRecycleBin.length > 0) {
        const nowPullMs = Date.now();
        const activePulledBin = pulledRecycleBin.filter((e) => {
          const expMs = Date.parse(e.expiresAt || '');
          return !Number.isFinite(expMs) || expMs > nowPullMs;
        });
        if (activePulledBin.length > 0) {
          setRecycleBin((prev) => mergeByTimestampList(prev, activePulledBin, 'deletedAt'));
        }
      }
      if (Array.isArray(pulledClosedYears) && pulledClosedYears.length > 0) {
        setClosedFinancialYears((prev) => mergeByTimestampList(prev, pulledClosedYears, 'closedAt'));
      }

      // 3. ID-based union merge with non-reduction guarantee: NEVER reduce local records
      const pullConflicts: SyncConflict[] = [];

      if (!collectionFailed.products && cloudProducts && cloudProducts.length > 0) {
        const deletedIds = getDeletedProductIds();
        const pendingMap = getPendingProductMap();
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Product>({
          recordType: 'product',
          localRecords: productsRef.current,
          incomingRecords: cloudProducts,
          deletedIds,
          pendingMap,
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length >= productsRef.current.length) {
          void saveAllProductImagesToIndexedDB(merged);
          productsRef.current = merged;
          setProducts(merged);
          safeSetJSON('retail_pos_products', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_products'), merged);
          } catch {}
          pullConflicts.push(...conflicts);
        }
      }

      if (!collectionFailed.transactions && cloudSales && cloudSales.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
          recordType: 'transaction',
          localRecords: transactionsRef.current,
          incomingRecords: cloudSales,
          pendingMap: getPendingRecordMap<Transaction>('sale'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length >= transactionsRef.current.length) {
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          pullConflicts.push(...conflicts);
        }
      }

      if (!collectionFailed.customers && cloudCustomers && cloudCustomers.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Customer>({
          recordType: 'customer',
          localRecords: customersRef.current,
          incomingRecords: cloudCustomers,
          pendingMap: getPendingRecordMap<Customer>('customer'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length > 0 && merged.length >= customersRef.current.length) {
          customersRef.current = merged;
          setCustomers(merged);
          safeSetJSON('retail_pos_customers', merged);
          for (const scope of resolveLocalStorageScopesForCloud(targetPullStoreId)) {
            saveToIDB(resolveTenantStorageKey('retail_pos_customers', scope), merged).catch(() => {});
          }
          pullConflicts.push(...conflicts);
        }
      }

      if (!collectionFailed.suppliers && cloudSuppliers && cloudSuppliers.length > 0) {
        const deletedIds: string[] = safeGetJSON('retail_pos_deleted_suppliers', []);
        const deletedSet = new Set(deletedIds);
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Supplier>({
          recordType: 'supplier',
          localRecords: suppliersRef.current,
          incomingRecords: cloudSuppliers,
          deletedIds: deletedSet,
          pendingMap: getPendingRecordMap<Supplier>('supplier'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length > 0 && merged.length >= suppliersRef.current.length) {
          suppliersRef.current = merged;
          setSuppliers(merged);
          safeSetJSON('retail_pos_suppliers', merged);
          for (const scope of resolveLocalStorageScopesForCloud(targetPullStoreId)) {
            saveToIDB(resolveTenantStorageKey('retail_pos_suppliers', scope), merged).catch(() => {});
          }
          pullConflicts.push(...conflicts);
        }
      }

      if (!collectionFailed.expenses && cloudExpenses && cloudExpenses.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Expense>({
          recordType: 'expense',
          localRecords: expensesRef.current,
          incomingRecords: cloudExpenses,
          pendingMap: getPendingRecordMap<Expense>('expense'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length >= expensesRef.current.length) {
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          expensesRef.current = merged;
          setExpenses(merged);
          safeSetJSON('retail_pos_expenses', merged);
          pullConflicts.push(...conflicts);
        }
      }

      if (!collectionFailed.users && cloudUsers && cloudUsers.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<User>({
          recordType: 'user',
          localRecords: allUsersRef.current,
          incomingRecords: cloudUsers,
          pendingMap: getPendingRecordMap<User>('user'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Cloud Pull',
        });
        if (merged.length >= allUsersRef.current.length) {
          allUsersRef.current = merged;
          setAllUsers(merged);
          safeSetJSON('retail_pos_users', merged);
          reconcileActiveWorkerWithRoster(merged);
          pullConflicts.push(...conflicts);
        }
      }

      if (pullConflicts.length > 0) {
        enqueueSyncConflicts(pullConflicts, true);
      }

      if (quotaErrorHit || getIsQuotaExceeded()) {
        markQuotaExceeded();
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
      } else if (failedCollections === 0) {
        clearQuotaExceeded();
        setIsCloudQuotaExceeded(false);
        setCloudSyncStatus('synced');
        setLastSyncedTime(new Date().toLocaleTimeString());
      } else {
        setCloudSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      }

      addSyncHistoryEntry({
        operation: 'cloud_pull',
        status: quotaErrorHit || failedCollections > 0 ? 'partial' : 'success',
        syncedCount: totalPulled,
        failedCount: failedCollections,
        summary: `Pulled ${cloudProducts.length} products, ${cloudSales.length} sales, ${cloudCustomers.length} customers from Cloud Firestore`,
        errorDetails:
          (quotaErrorHit || failedCollections > 0) && lastFetchError
            ? lastFetchError instanceof Error
              ? lastFetchError.message
              : String(lastFetchError)
            : undefined,
      });

      return {
        productsCount: cloudProducts.length,
        salesCount: cloudSales.length,
        customersCount: cloudCustomers.length,
        suppliersCount: cloudSuppliers.length,
        expensesCount: cloudExpenses.length,
        usersCount: cloudUsers.length,
      };
    } catch (err) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCloudSyncStatus('offline');
      } else {
        setCloudSyncStatus('error');
      }
      addSyncHistoryEntry({
        operation: 'cloud_pull',
        status: 'failed',
        syncedCount: 0,
        failedCount: 1,
        summary: 'Failed to pull data from Cloud Firestore',
        errorDetails: err instanceof Error ? err.message : String(err),
      });
      throw err;
    } finally {
      pullInFlightRef.current = false;
      lastManualRefreshAtRef.current = Date.now();
    }
  };

  // Lightweight incremental delta sync (queries only updatedAt > cursor records + 10m TTL)
  const applySettingsBundleIncremental = useCallback(
    (bundle: StoreSettingsBundle | null, targetSid: string) => {
      if (!bundle || !targetSid) return;
      if (bundle.transaction && typeof bundle.transaction === 'object') {
        saveTransactionSettingsLocal(normalizeTransactionSettings(bundle.transaction), targetSid);
      }
      if (bundle.shop_controls && typeof bundle.shop_controls === 'object') {
        saveShopProtectionSettingsLocal(normalizeShopProtectionSettings(bundle.shop_controls), targetSid);
      }
      if (bundle.item && typeof bundle.item === 'object') {
        saveItemSettingsLocal(normalizeItemSettings(bundle.item), targetSid);
      }
      if (typeof bundle.general?.language === 'string' && bundle.general.language.trim()) {
        const normLang = normalizeLanguageCode(bundle.general.language);
        saveStoreLanguageLocal(normLang, targetSid);
        setActiveLanguage(normLang);
      }
      if (typeof bundle.general?.currency === 'string' && bundle.general.currency.trim()) {
        const normCurr = normalizeCurrencyCode(bundle.general.currency);
        saveStoreCurrencyLocal(normCurr, targetSid);
        setActiveCurrency(normCurr);
      }
      if (Array.isArray(bundle.general?.expenseCategories) && bundle.general.expenseCategories.length > 0) {
        const normExpCats = normalizeExpenseCategories(bundle.general.expenseCategories);
        saveExpenseCategoriesLocal(normExpCats, targetSid);
        setStoreExpenseCategories(normExpCats);
      }
    },
    []
  );

  const isSyncingMutexRef = useRef<boolean>(false);

  const handleSyncDeltaFromCloud = useCallback(
    async (
      force = false,
      extraOpts?: {
        skipProducts?: boolean;
        allowManual?: boolean;
        bypassCooldown?: boolean;
        skipSettingsBundle?: boolean;
      }
    ): Promise<{ syncedDocsCount: number; skipped: boolean; lastError?: string | null; channelErrors?: string[] }> => {
      if (isSyncingMutexRef.current) {
        return { syncedDocsCount: 0, skipped: true };
      }
      if (getIsQuotaExceeded()) {
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
        return { syncedDocsCount: 0, skipped: true };
      }
      if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setCloudSyncStatus('offline');
        return { syncedDocsCount: 0, skipped: true };
      }
      if (!isCloudSessionAuthenticated(auth.currentUser)) {
        return { syncedDocsCount: 0, skipped: true };
      }

      isSyncingMutexRef.current = true;
      const targetSid = effectiveCloudStoreId || getActiveTenantStoreId();
      try {
        const activeActor = currentUserRef.current;
        const allowSalesSync =
          isShopOwnerRef.current ||
          canViewAllSalesPermission(activeActor) ||
          canViewTodaySalesPermission(activeActor);
        const allowExpensesSync =
          isShopOwnerRef.current ||
          canViewAllExpensesPermission(activeActor) ||
          canViewOwnExpensesPermission(activeActor);
        const allowCashSync =
          isShopOwnerRef.current ||
          canViewBankAndTillStatementPermission(activeActor) ||
          allowSalesSync ||
          allowExpensesSync;
        const allowBankSync = isShopOwnerRef.current;
        const res = await syncStoreIncrementalDeltaFromCloud(effectiveCloudStoreId || undefined, {
          force,
          bypassCooldown: extraOpts?.bypassCooldown,
          skipProducts: extraOpts?.skipProducts,
          skipFinancials: !(allowSalesSync || allowExpensesSync || allowCashSync || allowBankSync),
          skipCashTransactions: !allowCashSync,
          skipBankAccounts: !allowBankSync,
          skipSettingsBundle: extraOpts?.skipSettingsBundle,
          allowManual: extraOpts?.allowManual,
          localCounts: {
            products: productsRef.current.length,
            transactions: transactionsRef.current.length,
            expenses: expensesRef.current.length,
            users: allUsersRef.current.length,
            cashTransactions: cashTransactionsRef.current.length,
            bankAccounts: bankAccountsRef.current.length,
          },
          fallbackCursors: {
            products: computeMaxUpdatedAtIso(productsRef.current),
            transactions: computeMaxUpdatedAtIso(transactionsRef.current),
            expenses: computeMaxUpdatedAtIso(expensesRef.current),
            users: computeMaxUpdatedAtIso(allUsersRef.current),
            cashTransactions: computeMaxUpdatedAtIso(cashTransactionsRef.current as any[]),
            bankAccounts: computeMaxUpdatedAtIso(bankAccountsRef.current as any[]),
          },
        });
        if (res.skipped) {
          return { syncedDocsCount: 0, skipped: true };
        }

        const deltaConflicts: SyncConflict[] = [];
        if (res.products.length > 0) {
          const { merged, conflicts } = mergeRecordsWithConflictDetection<Product>({
            recordType: 'product',
            localRecords: productsRef.current,
            incomingRecords: res.products,
            deletedIds: getDeletedProductIds(),
            pendingMap: getPendingProductMap(),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Incremental Delta Sync',
          });
          void saveAllProductImagesToIndexedDB(merged);
          if (haveProductListsChanged(productsRef.current, merged)) {
            productsRef.current = merged;
            setProducts(merged);
            try {
              saveToIDB(resolveTenantStorageKey('retail_pos_products'), merged);
            } catch {}
          }
          deltaConflicts.push(...conflicts);
        }

        if (allowSalesSync && res.transactions.length > 0) {
          const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
            recordType: 'transaction',
            localRecords: transactionsRef.current,
            incomingRecords: res.transactions,
            pendingMap: getPendingRecordMap<Transaction>('sale'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Incremental Delta Sync',
          });
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          if (haveTransactionListsChanged(transactionsRef.current, merged)) {
            transactionsRef.current = merged;
            setTransactions(merged);
            safeSetJSON('retail_pos_transactions', merged);
            safeSetJSON('pos_store_sales', merged);
            try {
              saveToIDB(resolveTenantStorageKey('retail_pos_transactions'), merged);
              saveToIDB(resolveTenantStorageKey('pos_store_sales'), merged);
            } catch {}
          }
          deltaConflicts.push(...conflicts);
        }

        if (allowExpensesSync && res.expenses.length > 0) {
          const { merged, conflicts } = mergeRecordsWithConflictDetection<Expense>({
            recordType: 'expense',
            localRecords: expensesRef.current,
            incomingRecords: res.expenses,
            pendingMap: getPendingRecordMap<Expense>('expense'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Incremental Delta Sync',
          });
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          expensesRef.current = merged;
          setExpenses(merged);
          safeSetJSON('retail_pos_expenses', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_expenses'), merged);
          } catch {}
          deltaConflicts.push(...conflicts);
        }

        if (allowCashSync && res.cashTransactions.length > 0) {
          const finalCash = mergeByTimestampList(cashTransactionsRef.current, res.cashTransactions, 'date');
          if (haveIdTimestampListsChanged(cashTransactionsRef.current, finalCash)) {
            cashTransactionsRef.current = finalCash;
            setCashTransactions(finalCash);
            safeSetJSON('retail_pos_cash_transactions', finalCash);
            try {
              saveToIDB(resolveTenantStorageKey('retail_pos_cash_transactions'), finalCash);
            } catch {}
          }
        }

        if (allowBankSync && res.bankAccounts.length > 0) {
          const finalBanks = mergeByTimestampList(bankAccountsRef.current, res.bankAccounts, 'updatedAt');
          if (haveIdTimestampListsChanged(bankAccountsRef.current, finalBanks)) {
            bankAccountsRef.current = finalBanks;
            setBankAccounts(finalBanks);
            try {
              saveToIDB(resolveTenantStorageKey('retail_pos_bank_accounts'), finalBanks);
            } catch {}
          }
        }

        if (res.users.length > 0) {
          const { merged, conflicts } = mergeRecordsWithConflictDetection<User>({
            recordType: 'user',
            localRecords: allUsersRef.current,
            incomingRecords: res.users,
            pendingMap: getPendingRecordMap<User>('user'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Incremental Delta Sync',
          });
          if (haveUserListsChanged(allUsersRef.current, merged)) {
            allUsersRef.current = merged;
            setAllUsers(merged);
          }
          reconcileActiveWorkerWithRoster(merged);
          deltaConflicts.push(...conflicts);
        }

        if (res.settingsBundle && targetSid) {
          applySettingsBundleIncremental(res.settingsBundle, targetSid);
        }

        if (deltaConflicts.length > 0) {
          enqueueSyncConflicts(deltaConflicts, true);
        }

        if (res.lastError) {
          setLastSyncError(res.lastError);
          setCloudSyncStatus('error');
        } else {
          setLastSyncError(null);
          setCloudSyncStatus('synced');
        }
        setLastSyncDocCount(res.syncedDocsCount);
        setLastSyncedTime(new Date().toLocaleTimeString());
        return {
          syncedDocsCount: res.syncedDocsCount,
          skipped: false,
          lastError: res.lastError || null,
          channelErrors: res.channelErrors || [],
        };
      } catch (err: any) {
        const errLabel = String(err?.code || err?.message || err || 'read-error').slice(0, 140);
        setLastSyncError(errLabel);
        if (isQuotaExceededError(err)) {
          markQuotaExceeded();
          setIsCloudQuotaExceeded(true);
          setCloudSyncStatus('quota_exceeded');
        } else {
          setCloudSyncStatus('error');
        }
        return { syncedDocsCount: 0, skipped: true, lastError: errLabel };
      } finally {
        isSyncingMutexRef.current = false;
      }
    },
    [effectiveCloudStoreId, applySettingsBundleIncremental]
  );

  const handleSyncDeltaFromCloudRef = useRef(handleSyncDeltaFromCloud);
  handleSyncDeltaFromCloudRef.current = handleSyncDeltaFromCloud;

  // On app startup, if a previous quota lock expired (>20m or new UTC/Pacific day), run ONE lightweight
  // document read to verify quota has reset and resume normal delta sync automatically.
  const hasProbedExpiredQuotaOnBootRef = useRef(false);
  useEffect(() => {
    if (hasProbedExpiredQuotaOnBootRef.current) return;
    if (isClientDemoMode || !isFirebaseAuthReady || !isCloudAuthReady || !isIdbProductsHydrated) return;
    if (!isNetworkOnlineForListeners) return;
    if (!needsQuotaResetProbe()) return;

    hasProbedExpiredQuotaOnBootRef.current = true;
    const targetSid = effectiveCloudStoreId || getActiveTenantStoreId();
    const storeId = targetSid && targetSid !== UNAUTHENTICATED_SCOPE_ID ? targetSid : undefined;
    let cancelled = false;

    verifyAndClearQuotaLock({ storeId })
      .then((res) => {
        if (cancelled) return;
        if (res.cleared) {
          if (getSyncBackoffState().pauseReason === 'quota') {
            resetSyncBackoffState();
          }
          setIsCloudQuotaExceeded(false);
          setCloudSyncStatus('synced');
          // Do not fire an automatic collection-wide delta wave on midnight quota reset;
          // normal foreground reopen / manual Sync Now will run incremental delta reads safely.
        } else if (res.stillQuotaExceeded) {
          setIsCloudQuotaExceeded(true);
          setCloudSyncStatus('quota_exceeded');
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    isClientDemoMode,
    isFirebaseAuthReady,
    isCloudAuthReady,
    isIdbProductsHydrated,
    isNetworkOnlineForListeners,
    effectiveCloudStoreId,
    handleSyncDeltaFromCloud,
  ]);

  // Manual "Retry Cloud Sync Now" action inside the Quota Details modal:
  // clears the stale quota flag, performs 1 lightweight Firestore read, and resumes delta sync
  // WITHOUT clearing IndexedDB or losing any pending offline sales.
  const handleRetryQuotaCloudCheck = useCallback(async (): Promise<{
    ok: boolean;
    stillQuotaExceeded?: boolean;
    offline?: boolean;
    message: string;
  }> => {
    if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return {
        ok: false,
        offline: true,
        message: 'Device is offline. Connect to Wi-Fi or mobile data and tap Retry Cloud Sync Now again. Your offline queue is safe.',
      };
    }

    const targetSid = effectiveCloudStoreId || getActiveTenantStoreId();
    const storeId = targetSid && targetSid !== UNAUTHENTICATED_SCOPE_ID ? targetSid : undefined;

    const probe = await verifyAndClearQuotaLock({ force: true, storeId });
    if (probe.cleared) {
      resetSyncBackoffState();
      setIsCloudQuotaExceeded(false);
      setCloudSyncStatus('synced');
      await resumeFirestoreNetwork();
      const deltaRes = await handleSyncDeltaFromCloud(true, { skipProducts: !storeId, allowManual: true });
      const msg =
        deltaRes.syncedDocsCount > 0
          ? `Quota reset confirmed! Exited Local Cache Mode and pulled ${deltaRes.syncedDocsCount} updated record(s) via delta sync. All offline queued items remain intact.`
          : 'Quota reset confirmed! Exited Local Cache Mode and resumed normal delta sync. All offline queued items remain intact.';
      pushActivityAlert('info', 'Cloud Sync Restored', msg);
      return { ok: true, message: msg };
    }
    if (probe.stillQuotaExceeded) {
      setIsCloudQuotaExceeded(true);
      setCloudSyncStatus('quota_exceeded');
      return {
        ok: false,
        stillQuotaExceeded: true,
        message: probe.error || 'Cloud Firestore daily quota is still exhausted. Local Cache Mode stays active and offline sales remain safe.',
      };
    }
    return {
      ok: false,
      offline: probe.offline,
      message: probe.error || 'Stale quota flag cleared. Reconnect to Wi-Fi/data to finish syncing.',
    };
  }, [effectiveCloudStoreId, handleSyncDeltaFromCloud, pushActivityAlert]);

  const MANUAL_SYNC_COOLDOWN_MS = 60 * 1000;
  const lastManualRefreshAtRef = useRef<number>(0);
  const lastManualSyncFailedRef = useRef<boolean>(false);
  const pullInFlightRef = useRef<boolean>(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [manualSyncCooldownSec, setManualSyncCooldownSec] = useState(0);
  const { pendingCount: pendingSyncBadgeCount } = useNetworkStatus();

  useEffect(() => {
    if (manualSyncCooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      const elapsed = Date.now() - lastManualRefreshAtRef.current;
      const remaining = Math.max(0, Math.ceil((MANUAL_SYNC_COOLDOWN_MS - elapsed) / 1000));
      setManualSyncCooldownSec(remaining);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [manualSyncCooldownSec]);

  const handleManualCloudRefresh = useCallback(async (options?: { forceOverrideCooldown?: boolean }) => {
    if (isManualRefreshing || pullInFlightRef.current || isSyncingMutexRef.current) return;
    const nowMs = Date.now();
    const elapsedMs = nowMs - lastManualRefreshAtRef.current;
    const bypassCooldown = Boolean(options?.forceOverrideCooldown || lastManualSyncFailedRef.current);
    if (!bypassCooldown && lastManualRefreshAtRef.current > 0 && elapsedMs < MANUAL_SYNC_COOLDOWN_MS) {
      const remainingSec = Math.max(1, Math.ceil((MANUAL_SYNC_COOLDOWN_MS - elapsedMs) / 1000));
      setManualSyncCooldownSec(remainingSec);
      pushActivityAlert(
        'info',
        'Recently Synced',
        `Please wait ${remainingSec}s before running another manual sync.`
      );
      return {
        syncedCount: 0,
        remainingCount: getPendingSyncCount(),
        productsCount: 0,
        cooldownRemainingSec: remainingSec,
      };
    }
    if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      pushActivityAlert('warning', 'Offline Mode', 'No internet connection. Your local sales and items are safe.');
      return { syncedCount: 0, remainingCount: getPendingSyncCount(), productsCount: 0 };
    }
    if (getIsQuotaExceeded() || needsQuotaResetProbe()) {
      const lockInfo = getQuotaLockInfo();
      if (lockInfo.isExpired || !lockInfo.isLocked || needsQuotaResetProbe()) {
        const probeSid = effectiveCloudStoreId || getActiveTenantStoreId();
        const probeRes = await verifyAndClearQuotaLock({
          storeId: probeSid && probeSid !== UNAUTHENTICATED_SCOPE_ID ? probeSid : undefined,
        });
        if (probeRes.cleared) {
          resetSyncBackoffState();
          setIsCloudQuotaExceeded(false);
          setCloudSyncStatus('synced');
        } else if (probeRes.stillQuotaExceeded) {
          setIsCloudQuotaExceeded(true);
          setCloudSyncStatus('quota_exceeded');
          pushActivityAlert(
            'warning',
            'Cloud Quota Still Reached',
            'Running safely from local cache. Auto re-tests after 20 minutes or midnight Pacific.'
          );
          return { syncedCount: 0, remainingCount: getPendingSyncCount(), productsCount: 0 };
        }
      } else {
        setIsCloudQuotaExceeded(true);
        setCloudSyncStatus('quota_exceeded');
        const minsLeft = Math.max(1, Math.ceil((20 * 60 * 1000 - lockInfo.ageMs) / 60000));
        pushActivityAlert(
          'warning',
          'Cloud Quota Reached',
          `Running safely from local cache (auto re-tests in ~${minsLeft}m). Open Details to run a manual check now.`
        );
        return { syncedCount: 0, remainingCount: getPendingSyncCount(), productsCount: 0 };
      }
    }

    lastManualSyncFailedRef.current = false;
    let syncHadIssue = false;
    lastManualRefreshAtRef.current = nowMs;
    setManualSyncCooldownSec(Math.ceil(MANUAL_SYNC_COOLDOWN_MS / 1000));
    pullInFlightRef.current = true;
    setIsManualRefreshing(true);
    try {
      const activePinSession = getStaffPinSession();
      if (!isAuthorizedCloudUser(auth.currentUser) && activePinSession?.storeId) {
        await registerPinStaffSessionInCloud(
          activePinSession.storeId,
          activePinSession,
          { signedInAt: activePinSession.signedInAt }
        ).catch(() => null);
      }

      await resumeFirestoreNetwork();
      const targetSid = effectiveCloudStoreId || getActiveTenantStoreId();
      const hasValidStore = Boolean(targetSid && targetSid !== UNAUTHENTICATED_SCOPE_ID);

      // Strict quota-safe Sync Now:
      // 1) Push pending offline queue first (never clears IndexedDB pending sales)
      // 2) Pull incremental DELTA updates (updatedAt > lastSyncAt cursor) and refresh active worker permissions
      const queueRes = await syncPendingQueueToCloud({ manual: true });
      const skipProductsOnManualSync = !hasValidStore;

      const activePinForRefresh = getStaffPinSession();
      const targetWorkerId = (activePinForRefresh?.workerId || currentUserRef.current?.id || '').trim();
      const targetWorkerEmail = (currentUserRef.current?.email || firebaseUser?.email || '').trim().toLowerCase();
      const shouldRefreshWorkerPerms =
        hasValidStore &&
        !isClientDemoMode &&
        !isCloudQuotaExceeded &&
        canAttemptCloudRead() &&
        Boolean((targetWorkerId && targetWorkerId !== 'usr-guest') || targetWorkerEmail);
      const scopedWorkerId = targetWorkerId && targetWorkerId !== 'usr-guest' ? targetWorkerId : null;
      const scopedWorkerEmail = targetWorkerEmail || null;
      if (shouldRefreshWorkerPerms) {
        invalidateSessionWorkerCache(targetSid, scopedWorkerId, scopedWorkerEmail);
      }

      const manualActor = currentUserRef.current;
      const allowManualSales =
        isShopOwnerRef.current ||
        canViewAllSalesPermission(manualActor) ||
        canViewTodaySalesPermission(manualActor);
      const allowManualExpenses =
        isShopOwnerRef.current ||
        canViewAllExpensesPermission(manualActor) ||
        canViewOwnExpensesPermission(manualActor);
      const allowManualCash =
        isShopOwnerRef.current ||
        canViewBankAndTillStatementPermission(manualActor) ||
        allowManualSales ||
        allowManualExpenses;
      const todayYmd = getLocalDateString();
      const manualTxWorkerScope =
        !isShopOwnerRef.current && !canViewAllSalesPermission(manualActor)
          ? (manualActor?.id || '').trim()
          : undefined;

      // Run strictly incremental delta sync FIRST (no double-reading transactions/expenses/cash on every Sync Now tap)
      const [
        deltaResult,
        pulledProfile,
        pulledSettingsBundle,
        freshWorker,
      ] = await Promise.all([
        // force=true bypasses 2h/24h TTL skip guards so Sync Now actually runs incremental delta queries
        handleSyncDeltaFromCloud(true, {
          bypassCooldown: true,
          skipProducts: skipProductsOnManualSync,
          skipSettingsBundle: true,
          allowManual: true,
        }),
        hasValidStore
          ? fetchStoreProfile(targetSid, { forceRefresh: false, allowManual: true }).catch(() => null)
          : Promise.resolve(null),
        hasValidStore
          ? fetchStoreSettingsBundleFromCloud(targetSid, { forceRefresh: false, allowManual: true }).catch(() => null)
          : Promise.resolve(null),
        shouldRefreshWorkerPerms
          ? fetchSingleWorkerFromCloud(targetSid, scopedWorkerId, scopedWorkerEmail, {
              forceRefresh: true,
            }).catch(() => null)
          : Promise.resolve(null),
      ]);

      // Only run bounded today-only reconciliation (max 50 docs) if delta errored for that channel or local cache is empty.
      const deltaErrs = deltaResult.channelErrors || [];
      const needTodaySalesFallback =
        hasValidStore &&
        allowManualSales &&
        !isClientDemoMode &&
        !isCloudQuotaExceeded &&
        canAttemptCloudRead({ allowManual: true }) &&
        (deltaErrs.some((e) => e.startsWith('transactions:')) || transactionsRef.current.length === 0);
      const needTodayExpensesFallback =
        hasValidStore &&
        allowManualExpenses &&
        !isClientDemoMode &&
        !isCloudQuotaExceeded &&
        canAttemptCloudRead({ allowManual: true }) &&
        (deltaErrs.some((e) => e.startsWith('expenses:')) || expensesRef.current.length === 0);
      const needCashFallback =
        hasValidStore &&
        allowManualCash &&
        !isClientDemoMode &&
        !isCloudQuotaExceeded &&
        canAttemptCloudRead({ allowManual: true }) &&
        (deltaErrs.some((e) => e.startsWith('cash_transactions:')) || cashTransactionsRef.current.length === 0);

      const [todaySalesReconciled, todayExpensesReconciled, reconciledCashTx] = await Promise.all([
        needTodaySalesFallback
          ? fetchTransactionsByDateRangeFromCloud(targetSid, todayYmd, todayYmd, {
              forceRefresh: true,
              limitCount: 50,
              allowManual: true,
              ...(manualTxWorkerScope ? { workerId: manualTxWorkerScope } : {}),
            }).catch(() => [] as Transaction[])
          : Promise.resolve([] as Transaction[]),
        needTodayExpensesFallback
          ? fetchExpensesByDateRangeFromCloud(targetSid, todayYmd, todayYmd, {
              forceRefresh: true,
              limitCount: 50,
              allowManual: true,
            }).catch(() => [] as Expense[])
          : Promise.resolve([] as Expense[]),
        needCashFallback
          ? fetchCashTransactionsFromCloud(targetSid, {
              forceRefresh: false,
              allowManual: true,
            }).catch(() => [] as CashTransaction[])
          : Promise.resolve([] as CashTransaction[]),
      ]);

      // Merge reconciled today's sales, expenses, and cash_transactions WITHOUT dropping prior receipts or offline queues
      if (allowManualSales && todaySalesReconciled.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
          recordType: 'transaction',
          localRecords: transactionsRef.current,
          incomingRecords: todaySalesReconciled,
          pendingMap: getPendingRecordMap<Transaction>('sale'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Sync Now Today Reconciliation',
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        if (haveTransactionListsChanged(transactionsRef.current, merged)) {
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          safeSetJSON('pos_store_sales', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_transactions', targetSid), merged);
            saveToIDB(resolveTenantStorageKey('pos_store_sales', targetSid), merged);
          } catch {}
        }
        if (conflicts.length > 0) {
          enqueueSyncConflicts(conflicts, false);
        }
      }
      if (allowManualExpenses && todayExpensesReconciled.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Expense>({
          recordType: 'expense',
          localRecords: expensesRef.current,
          incomingRecords: todayExpensesReconciled,
          pendingMap: getPendingRecordMap<Expense>('expense'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Sync Now Today Reconciliation',
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        expensesRef.current = merged;
        setExpenses(merged);
        safeSetJSON('retail_pos_expenses', merged);
        try {
          saveToIDB(resolveTenantStorageKey('retail_pos_expenses', targetSid), merged);
        } catch {}
        if (conflicts.length > 0) {
          enqueueSyncConflicts(conflicts, false);
        }
      }
      if (allowManualCash && reconciledCashTx.length > 0) {
        const finalCash = mergeByTimestampList(cashTransactionsRef.current, reconciledCashTx, 'date');
        if (haveIdTimestampListsChanged(cashTransactionsRef.current, finalCash)) {
          cashTransactionsRef.current = finalCash;
          setCashTransactions(finalCash);
          safeSetJSON('retail_pos_cash_transactions', finalCash);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_cash_transactions', targetSid), finalCash);
          } catch {}
        }
      }

      // 1-read cloud count check detects silent catalog drift (e.g. missed items or cursor skew)
      // and reconciles strictly while preserving all unsynced IndexedDB offline queue entries.
      let reconciledNote = '';
      if (hasValidStore && !isClientDemoMode && !isCloudQuotaExceeded && canAttemptCloudRead()) {
        const beforeCount = productsRef.current.length;
        const cloudProdCount = await fetchStoreProductsCountFromCloud(targetSid);
        const totalStockUnits = productsRef.current.reduce(
          (sum, p) => sum + Math.max(0, p.stockQuantity ?? p.stock ?? 0),
          0
        );
        console.info('[Rofani Sync Check]', {
          storeId: targetSid,
          workerId: scopedWorkerId || currentUserRef.current?.id || 'owner',
          role: currentUserRef.current?.role || 'Staff',
          localProducts: beforeCount,
          cloudProducts: cloudProdCount,
          stockUnits: totalStockUnits,
          transactions: transactionsRef.current.length,
          expenses: expensesRef.current.length,
          cashTransactions: cashTransactionsRef.current.length,
          bankAccounts: bankAccountsRef.current.length,
          pendingQueueCount: getPendingSyncCount(),
          deltaSkipped: deltaResult.skipped,
          lastSyncedAt: new Date().toISOString(),
        });
        if (cloudProdCount !== null && cloudProdCount !== beforeCount) {
          // Never auto-trigger a 1,500-doc full-collection scan on Sync Now; keep IndexedDB cache-first
          // and surface the drift so the owner can choose an explicit Full Re-Sync in Settings if desired.
          reconciledNote = `Catalog count mismatch detected (local ${beforeCount} vs cloud ${cloudProdCount}). Use Settings → Full Re-Sync only if needed. `;
        }
      }

      if (freshWorker && targetSid) {
        const { merged } = mergeRecordsWithConflictDetection<User>({
          recordType: 'user',
          localRecords: allUsersRef.current,
          incomingRecords: [freshWorker],
          pendingMap: getPendingRecordMap<User>('user'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Manual Sync Permission Refresh',
        });
        if (haveUserListsChanged(allUsersRef.current, merged)) {
          allUsersRef.current = merged;
          setAllUsers(merged);
          cacheTenantArrayLocally('retail_pos_users', targetSid, merged, 'users');
        }
        reconcileActiveWorkerWithRoster(merged);
      }

      if (pulledSettingsBundle && targetSid) {
        applySettingsBundleIncremental(pulledSettingsBundle, targetSid);
      }

      if (pulledProfile && targetSid) {
        if (
          pulledProfile.cashBalanceSummary &&
          typeof pulledProfile.cashBalanceSummary.balance === 'number' &&
          Number.isFinite(pulledProfile.cashBalanceSummary.balance) &&
          typeof pulledProfile.cashBalanceSummary.asOfTimestamp === 'number' &&
          Number.isFinite(pulledProfile.cashBalanceSummary.asOfTimestamp)
        ) {
          saveCashBalanceSummary(targetSid, pulledProfile.cashBalanceSummary);
        }
        const existingRef = storeProfileRef.current;
        const nextProfile =
          existingRef && existingRef.id === pulledProfile.id
            ? mergeStoreProfilesNonEmpty(existingRef, pulledProfile)
            : pulledProfile;
        const hydratedSettings = loadUnifiedStoreSettings(nextProfile.id, nextProfile);
        const resolvedFeatures =
          hydratedSettings.features || nextProfile.features || loadShopFeatures(nextProfile.id);
        const cleanStoreName = hydratedSettings.storeName
          ? isLegacyRofaniStoreBrand(hydratedSettings.storeName)
            ? 'Rofani POS'
            : hydratedSettings.storeName
          : isLegacyRofaniStoreBrand(nextProfile.storeName)
          ? 'Rofani POS'
          : nextProfile.storeName || 'Rofani POS';
        const mergedProfile: StoreSubscriptionProfile = {
          ...nextProfile,
          storeName: cleanStoreName,
          ...(resolvedFeatures ? { features: resolvedFeatures } : {}),
          storeSettings: {
            ...hydratedSettings,
            storeName: cleanStoreName,
          },
        };
        setStoreProfile(mergedProfile);
        safeSetJSON('rofani_pos_store_profile', mergedProfile);
        void saveToIDB(`rofani_idb_store_profile_${mergedProfile.id}`, mergedProfile);
        void saveToIDB(
          resolveTenantStorageKey('rofani_pos_store_profile', getActiveTenantStoreId()),
          mergedProfile
        );
        saveUnifiedStoreSettingsLocal(mergedProfile.id, {
          ...hydratedSettings,
          storeName: cleanStoreName,
        });
        if (resolvedFeatures) {
          syncShopFeaturesToModuleSettings(resolvedFeatures, mergedProfile.id);
        }
      }

      const reconciledExtraCount =
        (allowManualSales ? todaySalesReconciled.length : 0) +
        (allowManualExpenses ? todayExpensesReconciled.length : 0) +
        (allowManualCash ? reconciledCashTx.length : 0);
      const totalSyncedDocs = Math.max(deltaResult.syncedDocsCount, deltaResult.syncedDocsCount + reconciledExtraCount);

      setLastSyncedTime(new Date().toLocaleTimeString());
      const diagAfter = getSyncDiagnostics(targetSid);
      const effectiveError = deltaResult.lastError || diagAfter.lastError || null;
      setLastSyncError(effectiveError);
      setLastSyncDocCount(totalSyncedDocs);
      console.info('[Rofani Sync Diagnostic]', {
        storeId: targetSid,
        lastError: effectiveError || 'none',
        lastDocCount: totalSyncedDocs,
        deltaDocs: deltaResult.syncedDocsCount,
        todaySalesReconciled: todaySalesReconciled.length,
        todayExpensesReconciled: todayExpensesReconciled.length,
        cashReconciled: reconciledCashTx.length,
        pendingQueueCount: queueRes.remainingCount,
      });
      if (deltaResult.skipped || queueRes.remainingCount > 0 || Boolean(effectiveError)) {
        syncHadIssue = true;
      }
      const uploadedText =
        queueRes.syncedCount > 0 ? `Uploaded ${queueRes.syncedCount} pending record(s). ` : '';
      const remainingText =
        queueRes.remainingCount > 0 ? `${queueRes.remainingCount} record(s) still queued. ` : '';
      const catalogText = effectiveError
        ? `Cloud read error: ${effectiveError}.`
        : reconciledNote ||
          (totalSyncedDocs > 0
            ? `Pulled ${totalSyncedDocs} updated/reconciled record(s).`
            : 'Catalog & settings are already up to date.');
      pushActivityAlert(
        effectiveError || queueRes.remainingCount > 0 ? 'warning' : 'info',
        effectiveError ? 'Sync Issue Detected' : 'Store Synced',
        `${uploadedText}${remainingText}${catalogText}`.trim()
      );
      return {
        syncedCount: queueRes.syncedCount,
        remainingCount: queueRes.remainingCount,
        productsCount: totalSyncedDocs,
      };
    } catch (err: any) {
      syncHadIssue = true;
      const errLabel = String(err?.code || err?.message || err || 'sync-failed').slice(0, 140);
      setLastSyncError(errLabel);
      setCloudSyncStatus('error');
      pushActivityAlert('warning', 'Refresh Incomplete', `Cloud sync error: ${errLabel}. Local data is safe.`);
      return { syncedCount: 0, remainingCount: getPendingSyncCount(), productsCount: 0 };
    } finally {
      lastManualSyncFailedRef.current = syncHadIssue;
      if (syncHadIssue) {
        // Never lock the user out on "Wait Xs" after a failed or partial pull.
        lastManualRefreshAtRef.current = 0;
        setManualSyncCooldownSec(0);
      } else {
        lastManualRefreshAtRef.current = Date.now();
        setManualSyncCooldownSec(Math.ceil(MANUAL_SYNC_COOLDOWN_MS / 1000));
      }
      pullInFlightRef.current = false;
      setIsManualRefreshing(false);
    }
  }, [
    isManualRefreshing,
    effectiveCloudStoreId,
    handleSyncDeltaFromCloud,
    syncPendingQueueToCloud,
    applySettingsBundleIncremental,
    firebaseUser?.email,
    isClientDemoMode,
    isCloudQuotaExceeded,
    reconcileActiveWorkerWithRoster,
  ]);

  // Scoped date-range loader for historical ReportsView presets/custom ranges
  const inFlightReportRangeRef = useRef<
    Map<string, Promise<{ salesCount: number; expensesCount: number; pushedSalesCount?: number; error?: string | null }>>
  >(new Map());
  const handleSyncReportDateRange = useCallback(
    async (
      startIso: string,
      endIso: string,
      options?: { forceRefresh?: boolean; workerId?: string; includeExpenses?: boolean }
    ): Promise<{ salesCount: number; expensesCount: number; pushedSalesCount?: number; error?: string | null }> => {
      const activeRangeActor = currentUserRef.current;
      const allowRangeSales =
        isShopOwnerRef.current ||
        canViewAllSalesPermission(activeRangeActor) ||
        canViewTodaySalesPermission(activeRangeActor);
      const allowRangeExpenses =
        isShopOwnerRef.current ||
        canViewAllExpensesPermission(activeRangeActor) ||
        canViewOwnExpensesPermission(activeRangeActor);
      if (!allowRangeSales && !allowRangeExpenses) {
        return { salesCount: 0, expensesCount: 0, pushedSalesCount: 0, error: null };
      }
      const sid = effectiveCloudStoreId || undefined;
      if (!canAttemptCloudRead({ allowManual: true })) {
        return {
          salesCount: 0,
          expensesCount: 0,
          pushedSalesCount: 0,
          error: getIsQuotaExceeded()
            ? 'Cloud quota reached — showing local cached records.'
            : 'Device is offline — showing local cached records.',
        };
      }
      const includeExpenses = options?.includeExpenses !== false && allowRangeExpenses;
      const scopedWorkerId =
        !isShopOwnerRef.current && !canViewAllSalesPermission(activeRangeActor)
          ? (activeRangeActor?.id || '').trim()
          : (options?.workerId || '').trim();
      const forcePull = options?.forceRefresh === true;
      const flightKey = `${sid || 'local'}::${startIso.slice(0, 10)}::${endIso.slice(0, 10)}::${scopedWorkerId || '*'}::${includeExpenses ? 'exp' : 'tx'}`;
      if (!forcePull) {
        const existing = inFlightReportRangeRef.current.get(flightKey);
        if (existing) return existing;
      }

      const task = (async (): Promise<{
        salesCount: number;
        expensesCount: number;
        pushedSalesCount?: number;
        error?: string | null;
      }> => {
        try {
          // 1) Push pending local queued sales FIRST before pulling from Firestore
          //    so unpushed sales reach the cloud and never get shadowed by a pull.
          let pushedSalesCount = 0;
          let pushError: string | null = null;
          const pendingSalesBeforePull = getPendingSyncQueue().filter((it) => it.type === 'sale');
          if (pendingSalesBeforePull.length > 0) {
            const queueRes = await syncPendingQueueToCloud({
              manual: true,
              bypassCooldown: true,
            });
            pushedSalesCount = queueRes.syncedCount || 0;
            if (queueRes.errorMessage && queueRes.remainingCount > 0) {
              pushError = queueRes.errorMessage;
            }
          }

          // 2) Support "All" preset via batched 40/page backfill so users never tap Load More 10 times.
          const todayEatYmd = getLocalDateString();
          const yesterdayEatYmd = getLocalDateString(new Date(Date.now() - 24 * 60 * 60 * 1000));
          const reqStartDay = (startIso || '').slice(0, 10);
          const reqEndDay = (endIso || '').slice(0, 10);
          const isAllSalesRequest = !reqStartDay || reqStartDay <= '2000-01-01';
          if (isAllSalesRequest && allowRangeSales) {
            const bfRes = await backfillAllSalesFromCloud(sid, {
              batchSize: 40,
              allowManual: true,
              onProgress: (p) => setSalesBackfillProgress(p),
              onBatch: (batchItems) => {
                if (!batchItems.length) return;
                const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
                  recordType: 'transaction',
                  localRecords: transactionsRef.current,
                  incomingRecords: batchItems,
                  pendingMap: getPendingRecordMap<Transaction>('sale'),
                  resolvedFingerprints: resolvedConflictFingerprintsRef.current,
                  sourceLabel: 'All Sales Firestore Backfill',
                });
                merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                if (haveTransactionListsChanged(transactionsRef.current, merged)) {
                  transactionsRef.current = merged;
                  setTransactions(merged);
                  safeSetJSON('retail_pos_transactions', merged);
                  safeSetJSON('pos_store_sales', merged);
                  try {
                    saveToIDB(resolveTenantStorageKey('retail_pos_transactions', sid), merged);
                    saveToIDB(resolveTenantStorageKey('pos_store_sales', sid), merged);
                  } catch {}
                }
                if (conflicts.length > 0) {
                  enqueueSyncConflicts(conflicts, false);
                }
              },
            });
            setTimeout(() => {
              setSalesBackfillProgress((cur) => (cur?.phase === 'done' ? null : cur));
            }, 3500);
            if (bfRes.error) {
              setLastSyncError(`report_range: ${bfRes.error}`);
              return {
                salesCount: transactionsRef.current.length,
                expensesCount: 0,
                pushedSalesCount,
                error: bfRes.error,
              };
            }
            setCloudSyncStatus('synced');
            setLastSyncedTime(new Date().toLocaleTimeString());
            return {
              salesCount: bfRes.syncedCount || transactionsRef.current.length,
              expensesCount: 0,
              pushedSalesCount,
              error: null,
            };
          }

          const effectiveStartDay =
            reqStartDay === todayEatYmd && reqEndDay === todayEatYmd ? yesterdayEatYmd : startIso;
          const effectiveEndDay =
            reqStartDay === todayEatYmd && reqEndDay === todayEatYmd ? todayEatYmd : endIso;

          let rangeReadError: string | null = null;
          const txOpts = {
            forceRefresh: forcePull,
            allowManual: true,
            limitCount: 200,
            ...(scopedWorkerId ? { workerId: scopedWorkerId } : {}),
            onError: (err: unknown) => {
              rangeReadError = String(
                (err as any)?.code || (err as any)?.message || err || 'read-error'
              ).slice(0, 160);
            },
          };
          const expOpts = {
            forceRefresh: forcePull,
            allowManual: true,
            limitCount: 50,
          };
          const [rangeSales, rangeExpenses] = await Promise.all([
            allowRangeSales
              ? fetchTransactionsByDateRangeFromCloud(sid, effectiveStartDay, effectiveEndDay, txOpts)
              : Promise.resolve([] as Transaction[]),
            includeExpenses
              ? fetchExpensesByDateRangeFromCloud(sid, startIso, endIso, expOpts)
              : Promise.resolve([] as Expense[]),
          ]);

          // 3) Merge incoming Firestore sales while protecting ALL unpushed local queued sales.
          const rangeConflicts: SyncConflict[] = [];
          if (rangeSales.length > 0) {
            const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
              recordType: 'transaction',
              localRecords: transactionsRef.current,
              incomingRecords: rangeSales,
              pendingMap: getPendingRecordMap<Transaction>('sale'),
              resolvedFingerprints: resolvedConflictFingerprintsRef.current,
              sourceLabel: 'Scoped Report Date-Range Sync',
            });
            merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            if (haveTransactionListsChanged(transactionsRef.current, merged)) {
              transactionsRef.current = merged;
              setTransactions(merged);
              safeSetJSON('retail_pos_transactions', merged);
              safeSetJSON('pos_store_sales', merged);
              try {
                saveToIDB(resolveTenantStorageKey('retail_pos_transactions', sid), merged);
                saveToIDB(resolveTenantStorageKey('pos_store_sales', sid), merged);
              } catch {}
            }
            rangeConflicts.push(...conflicts);
          }
          if (includeExpenses && rangeExpenses.length > 0) {
            const { merged, conflicts } = mergeRecordsWithConflictDetection<Expense>({
              recordType: 'expense',
              localRecords: expensesRef.current,
              incomingRecords: rangeExpenses,
              pendingMap: getPendingRecordMap<Expense>('expense'),
              resolvedFingerprints: resolvedConflictFingerprintsRef.current,
              sourceLabel: 'Scoped Report Date-Range Sync',
            });
            merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            expensesRef.current = merged;
            setExpenses(merged);
            safeSetJSON('retail_pos_expenses', merged);
            try {
              saveToIDB(resolveTenantStorageKey('retail_pos_expenses', sid), merged);
            } catch {}
            rangeConflicts.push(...conflicts);
          }
          if (rangeConflicts.length > 0) {
            enqueueSyncConflicts(rangeConflicts, false);
          }

          // Count sales matching the user's exact requested EAT date range for the toast.
          const visibleSalesCount = rangeSales.filter((tx) => {
            const txKey = getTransactionLocalDateKey(tx);
            return Boolean(txKey && txKey >= reqStartDay && txKey <= reqEndDay);
          }).length;

          const combinedError = rangeReadError || pushError;
          if (combinedError) {
            setLastSyncError(`report_range: ${combinedError}`);
            if (isQuotaExceededError(combinedError)) {
              markQuotaExceeded();
              setIsCloudQuotaExceeded(true);
              setCloudSyncStatus('quota_exceeded');
            } else {
              setCloudSyncStatus('error');
            }
            return {
              salesCount: visibleSalesCount,
              expensesCount: rangeExpenses.length,
              pushedSalesCount,
              error: combinedError,
            };
          }

          setLastSyncError((prev) =>
            prev && (prev.startsWith('report_range:') || prev.startsWith('sale_write:')) ? null : prev
          );
          setCloudSyncStatus('synced');
          setLastSyncedTime(new Date().toLocaleTimeString());
          return {
            salesCount: visibleSalesCount,
            expensesCount: rangeExpenses.length,
            pushedSalesCount,
            error: null,
          };
        } catch (err: any) {
          const errLabel = String(err?.code || err?.message || err || 'read-error').slice(0, 140);
          setLastSyncError(`report_range: ${errLabel}`);
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            setIsCloudQuotaExceeded(true);
            setCloudSyncStatus('quota_exceeded');
          } else {
            setCloudSyncStatus('error');
          }
          return { salesCount: 0, expensesCount: 0, pushedSalesCount: 0, error: errLabel };
        }
      })().finally(() => {
        inFlightReportRangeRef.current.delete(flightKey);
      });

      inFlightReportRangeRef.current.set(flightKey, task);
      return task;
    },
    [effectiveCloudStoreId, syncPendingQueueToCloud]
  );

  // Batched 40/page Firestore backfill: pulls ALL receipts from stores/{storeId}/sales
  // into IndexedDB with live "Syncing old sales... 40/224" progress.
  // Also mirrors owner's local history into stores/{storeId}/sales if cloud has fewer docs.
  const handleBackfillAllSales = useCallback(
    async (opts?: { forceMirror?: boolean }): Promise<{ syncedCount: number; totalCount: number; error: string | null }> => {
      const sid = effectiveCloudStoreId || undefined;
      if (!sid || isClientDemoMode || isCloudQuotaExceeded || !isCloudSessionAuthenticated(auth.currentUser)) {
        return { syncedCount: 0, totalCount: 0, error: null };
      }
      if (!canAttemptCloudRead({ allowManual: true })) {
        return { syncedCount: 0, totalCount: 0, error: 'Offline or quota-capped.' };
      }

      const mergeSalesBatch = (incoming: Transaction[], label: string) => {
        if (!incoming || incoming.length === 0) return;
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
          recordType: 'transaction',
          localRecords: transactionsRef.current,
          incomingRecords: incoming,
          pendingMap: getPendingRecordMap<Transaction>('sale'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: label,
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        if (haveTransactionListsChanged(transactionsRef.current, merged)) {
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          safeSetJSON('pos_store_sales', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_transactions', sid), merged);
            saveToIDB(resolveTenantStorageKey('pos_store_sales', sid), merged);
          } catch {}
        }
        if (conflicts.length > 0) {
          enqueueSyncConflicts(conflicts, false);
        }
      };

      // Owner: ensure ALL local sales are mirrored to stores/{storeId}/sales first
      if (isShopOwnerRef.current && (opts?.forceMirror || !hasCompletedSalesMirror(sid))) {
        if (transactionsRef.current.length > 0) {
          const mirrorRes = await mirrorSalesToSalesCollection(sid, transactionsRef.current, {
            batchSize: 20,
            force: opts?.forceMirror,
            onProgress: (p) => setSalesBackfillProgress(p),
            onSkippedSalesChange: (list) => setSkippedMirrorSales(list),
          });
          if (Array.isArray(mirrorRes.skippedSales)) {
            setSkippedMirrorSales(mirrorRes.skippedSales);
          }
          if (mirrorRes.error) {
            return {
              syncedCount: mirrorRes.syncedCount,
              totalCount: mirrorRes.totalCount,
              error: mirrorRes.error,
            };
          }
        }
      }

      const res = await backfillAllSalesFromCloud(sid, {
        batchSize: 40,
        allowManual: true,
        onProgress: (p) => setSalesBackfillProgress(p),
        onBatch: (batchItems) => mergeSalesBatch(batchItems, 'First-Login Sales Backfill'),
      });
      if (!res.error) {
        setLastSyncedTime(new Date().toLocaleTimeString());
        setTimeout(() => {
          setSalesBackfillProgress((cur) => (cur?.phase === 'done' ? null : cur));
        }, 3500);
      }
      return { syncedCount: res.syncedCount, totalCount: res.totalCount, error: res.error };
    },
    [effectiveCloudStoreId, isClientDemoMode, isCloudQuotaExceeded]
  );

  // Automatic one-time first-login sales backfill (batches of 40) from stores/{storeId}/sales.
  // Never wipes IndexedDB offline queues and only runs if not yet completed or server count > local count.
  useEffect(() => {
    if (!topLevelCloudListenerStoreId || !effectiveCloudStoreId || isClientDemoMode || isCloudQuotaExceeded) return;
    if (!isCloudSessionAuthenticated(auth.currentUser)) return;
    const sid = effectiveCloudStoreId;
    const runKey = `${sid}::${currentUser?.id || 'anon'}::${isShopOwner ? 'owner' : 'worker'}`;
    if (salesBackfillAttemptedRef.current === runKey) return;
    salesBackfillAttemptedRef.current = runKey;

    let cancelled = false;
    (async () => {
      try {
        const initialSkipped = loadSkippedMirrorSales(sid);
        if (!cancelled && initialSkipped.length > 0) {
          setSkippedMirrorSales(initialSkipped);
        }
        if (isShopOwnerRef.current && !hasCompletedSalesMirror(sid) && transactionsRef.current.length > 0) {
          const mirrorRes = await mirrorSalesToSalesCollection(sid, transactionsRef.current, {
            batchSize: 20,
            onProgress: (p) => {
              if (!cancelled) setSalesBackfillProgress(p);
            },
            onSkippedSalesChange: (list) => {
              if (!cancelled) setSkippedMirrorSales(list);
            },
          });
          if (!cancelled && Array.isArray(mirrorRes.skippedSales)) {
            setSkippedMirrorSales(mirrorRes.skippedSales);
          }
          if (mirrorRes.error || cancelled) return;
        }

        const alreadyDone = hasCompletedSalesBackfill(sid);
        const cloudCount = await getCloudSalesCount(sid);
        if (cancelled) return;
        const localCount = transactionsRef.current.length;
        const needsBackfill =
          !alreadyDone ||
          (cloudCount !== null && cloudCount > localCount);

        if (needsBackfill && (cloudCount === null || cloudCount > 0)) {
          await handleBackfillAllSales();
        }
      } catch {
        // Non-blocking — errors surface via salesBackfillProgress / lastSyncError
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    topLevelCloudListenerStoreId,
    effectiveCloudStoreId,
    isClientDemoMode,
    isCloudQuotaExceeded,
    currentUser?.id,
    isShopOwner,
    handleBackfillAllSales,
  ]);

  // Manual paginated loader for older historical sales (40 docs/tap) directly from Firestore stores/{storeId}/sales
  // using orderBy('createdAt', 'desc'), limit(40) with DocumentSnapshot cursor (never local IndexedDB).
  const handleLoadMoreOlderSales = useCallback(
    async (
      _beforeDateIso?: string
    ): Promise<{ addedCount: number; hasMore: boolean; oldestDate: string | null; error?: string | null }> => {
      const activeActor = currentUserRef.current;
      const allowSales =
        isShopOwnerRef.current ||
        canViewAllSalesPermission(activeActor) ||
        canViewTodaySalesPermission(activeActor);
      if (!allowSales) {
        return { addedCount: 0, hasMore: false, oldestDate: null, error: 'Permission required to view older sales.' };
      }
      const sid = effectiveCloudStoreId || undefined;
      if (!canAttemptCloudRead({ allowManual: true })) {
        return { addedCount: 0, hasMore: true, oldestDate: null, error: 'Cloud read paused (offline or quota-capped).' };
      }

      const prevCount = transactionsRef.current.length;
      const pageRes = await fetchOlderSalesPageFromCloud(sid, {
        limitCount: 40,
        allowManual: true,
      });
      if (pageRes.error) {
        return { addedCount: 0, hasMore: pageRes.hasMore, oldestDate: pageRes.oldestDate, error: pageRes.error };
      }
      if (pageRes.items.length > 0) {
        const { merged, conflicts } = mergeRecordsWithConflictDetection<Transaction>({
          recordType: 'transaction',
          localRecords: transactionsRef.current,
          incomingRecords: pageRes.items,
          pendingMap: getPendingRecordMap<Transaction>('sale'),
          resolvedFingerprints: resolvedConflictFingerprintsRef.current,
          sourceLabel: 'Load More Old Sales (Firestore)',
        });
        merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        if (haveTransactionListsChanged(transactionsRef.current, merged)) {
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          safeSetJSON('pos_store_sales', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_transactions', sid), merged);
            saveToIDB(resolveTenantStorageKey('pos_store_sales', sid), merged);
          } catch {}
        }
        if (conflicts.length > 0) {
          enqueueSyncConflicts(conflicts, false);
        }
        setLastSyncedTime(new Date().toLocaleTimeString());
        const addedCount = Math.max(0, merged.length - prevCount);
        return {
          addedCount,
          hasMore: pageRes.hasMore,
          oldestDate: pageRes.oldestDate,
          error: null,
        };
      }
      return {
        addedCount: 0,
        hasMore: false,
        oldestDate: pageRes.oldestDate,
        error: null,
      };
    },
    [effectiveCloudStoreId]
  );

  // One-time, rate-limited (24h cooldown) batched repair for historical Cash-in-Hand, 14-day sales average, and stock totals.
  // NEVER touches or clears IndexedDB offline queues (pendingSyncQueue).
  const repairResyncInFlightRef = useRef(false);
  const handleRepairFullResync = useCallback(
    async (onProgress?: (progress: RepairResyncProgress) => void): Promise<RepairResyncResult> => {
      const targetSid = effectiveCloudStoreId || getActiveTenantStoreId();
      if (repairResyncInFlightRef.current) {
        return {
          products: [],
          transactions: [],
          expenses: [],
          cashTransactions: [],
          totalDocsRead: 0,
          counts: { products: 0, transactions: 0, expenses: 0, cashTransactions: 0 },
          errors: ['Repair / Full Resync is already running.'],
          cooldownInfo: getRepairResyncCooldownInfo(targetSid),
        };
      }
      repairResyncInFlightRef.current = true;
      setCloudSyncStatus('syncing');
      try {
        const actor = currentUserRef.current;
        const allowSales =
          isShopOwnerRef.current ||
          canViewAllSalesPermission(actor) ||
          canViewTodaySalesPermission(actor);
        const allowExpenses =
          isShopOwnerRef.current ||
          canViewAllExpensesPermission(actor) ||
          canViewOwnExpensesPermission(actor);
        const allowCash =
          isShopOwnerRef.current ||
          canViewBankAndTillStatementPermission(actor) ||
          allowSales ||
          allowExpenses;
        const workerScope =
          !isShopOwnerRef.current && !canViewAllSalesPermission(actor)
            ? (actor?.id || '').trim() || undefined
            : undefined;

        const res = await runBatchedStoreRepairResync(targetSid, {
          allowProducts: true,
          allowSales,
          allowExpenses,
          allowCash,
          salesDaysBack: 30,
          workerId: workerScope,
          onProgress,
        });

        if (res.products.length > 0) {
          const { merged } = mergeRecordsWithConflictDetection<Product>({
            recordType: 'product',
            localRecords: productsRef.current,
            incomingRecords: res.products,
            deletedIds: getDeletedProductIds(),
            pendingMap: getPendingProductMap(),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Batched Repair / Full Resync',
          });
          void saveAllProductImagesToIndexedDB(merged);
          productsRef.current = merged;
          setProducts(merged);
          safeSetJSON('retail_pos_products', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_products', targetSid), merged);
          } catch {}
        }

        if (allowSales && res.transactions.length > 0) {
          const { merged } = mergeRecordsWithConflictDetection<Transaction>({
            recordType: 'transaction',
            localRecords: transactionsRef.current,
            incomingRecords: res.transactions,
            pendingMap: getPendingRecordMap<Transaction>('sale'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Batched Repair / Full Resync',
          });
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          transactionsRef.current = merged;
          setTransactions(merged);
          safeSetJSON('retail_pos_transactions', merged);
          safeSetJSON('pos_store_sales', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_transactions', targetSid), merged);
            saveToIDB(resolveTenantStorageKey('pos_store_sales', targetSid), merged);
          } catch {}
        }

        if (allowExpenses && res.expenses.length > 0) {
          const { merged } = mergeRecordsWithConflictDetection<Expense>({
            recordType: 'expense',
            localRecords: expensesRef.current,
            incomingRecords: res.expenses,
            pendingMap: getPendingRecordMap<Expense>('expense'),
            resolvedFingerprints: resolvedConflictFingerprintsRef.current,
            sourceLabel: 'Batched Repair / Full Resync',
          });
          merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          expensesRef.current = merged;
          setExpenses(merged);
          safeSetJSON('retail_pos_expenses', merged);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_expenses', targetSid), merged);
          } catch {}
        }

        if (allowCash && res.cashTransactions.length > 0) {
          const mergedCash = mergeByTimestampList(cashTransactionsRef.current, res.cashTransactions, 'date');
          cashTransactionsRef.current = mergedCash;
          setCashTransactions(mergedCash);
          safeSetJSON('retail_pos_cash_transactions', mergedCash);
          try {
            saveToIDB(resolveTenantStorageKey('retail_pos_cash_transactions', targetSid), mergedCash);
          } catch {}
        }

        // Persist a compact verified Cash-in-Hand summary balance locally (and to stores/{storeId} for owners)
        // so normal startups read 1 summary doc instead of scanning all historical sales & expenses.
        if (!res.rateLimited && allowCash) {
          const verifiedSummary = computeCashInHandSummary({
            transactions: transactionsRef.current,
            expenses: expensesRef.current,
            cashTransactions: cashTransactionsRef.current,
            summaryBaseline: null,
          });
          const latestAsOfMs = Math.max(
            Date.now(),
            verifiedSummary.movements[0]?.timestamp || 0
          );
          const summarySnapshot = {
            balance: Math.round(verifiedSummary.currentCashBalance * 100) / 100,
            asOfTimestamp: latestAsOfMs,
            updatedAt: new Date(latestAsOfMs).toISOString(),
          };
          saveCashBalanceSummary(targetSid, summarySnapshot);
          if (isShopOwnerRef.current && targetSid && targetSid !== UNAUTHENTICATED_SCOPE_ID) {
            void saveCashBalanceSummaryToStoreDoc(targetSid, summarySnapshot);
          }
        }

        const firstErr = res.errors[0] || null;
        setLastSyncError(firstErr);
        setLastSyncDocCount(res.totalDocsRead);
        setLastSyncedTime(new Date().toLocaleTimeString());
        setCloudSyncStatus(res.rateLimited ? 'synced' : firstErr ? 'error' : 'synced');

        if (res.rateLimited) {
          pushActivityAlert(
            'info',
            'Repair Already Run',
            `Next Repair / Full Resync allowed in ~${res.cooldownInfo.remainingHours}h.`
          );
        } else if (firstErr && res.totalDocsRead === 0) {
          pushActivityAlert(
            'warning',
            'Repair Incomplete',
            `${firstErr}. Local data and offline queues remain safe.`
          );
        } else {
          pushActivityAlert(
            firstErr ? 'warning' : 'info',
            firstErr ? 'Repair Partially Completed' : 'Repair / Full Resync Done',
            `Synced ${res.counts.products} items, ${res.counts.transactions} sales (30d), ${res.counts.expenses} expenses & ${res.counts.cashTransactions} cash entries. Offline queue untouched.`
          );
        }
        return res;
      } finally {
        repairResyncInFlightRef.current = false;
      }
    },
    [effectiveCloudStoreId, pushActivityAlert]
  );

  // Resolve a timestamp-tie sync conflict chosen in the Conflict Resolution Assistant modal
  const handleResolveSyncConflict = async (
    conflict: SyncConflict,
    choice: ConflictResolutionChoice,
    customMergedRecord?: Record<string, any>
  ) => {
    const targetCloudStoreId = effectiveCloudStoreId || undefined;
    const nowIso = new Date().toISOString();
    const chosenBase =
      choice === 'remote'
        ? conflict.remoteRecord
        : choice === 'custom' && customMergedRecord
        ? customMergedRecord
        : conflict.localRecord;

    const shouldPushToCloud = choice === 'local' || choice === 'custom';
    const resolvedRecord: any = shouldPushToCloud
      ? {
          ...chosenBase,
          updatedAt: nowIso,
          ...(conflict.recordType === 'transaction' ? { editedAt: nowIso } : {}),
        }
      : { ...chosenBase };

    if (
      conflict.recordType === 'product' &&
      !resolvedRecord.imageUrl &&
      conflict.localRecord?.imageUrl
    ) {
      resolvedRecord.imageUrl = conflict.localRecord.imageUrl;
    }

    const upsertById = <T extends { id: string }>(list: T[], item: T): T[] => {
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx > -1) {
        const next = [...list];
        next[idx] = item;
        return next;
      }
      return [item, ...list];
    };

    if (conflict.recordType === 'product') {
      const prod = resolvedRecord as Product;
      unmarkProductDeletedLocally(prod.id);
      if (prod.imageUrl && prod.imageUrl.trim() !== '') {
        saveProductImageToIndexedDB(prod.id, prod.imageUrl);
      }
      const nextList = upsertById(productsRef.current, prod);
      productsRef.current = nextList;
      setProducts(nextList);
      safeSetJSON('retail_pos_products', nextList);
      try {
        saveToIDB(resolveTenantStorageKey('retail_pos_products'), nextList);
      } catch {}

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'product',
            description: `Conflict Resolved (Local/Merged): ${prod.name}`,
            data: prod,
          });
        } else {
          try {
            await saveProductToCloud(prod, targetCloudStoreId);
            clearPendingSyncItemsForRecord('product', prod.id);
          } catch {
            addPendingSyncItem({
              type: 'product',
              description: `Conflict Resolved (Local/Merged): ${prod.name}`,
              data: prod,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('product', prod.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'products', [prod]);
      }
    } else if (conflict.recordType === 'customer') {
      const cust = resolvedRecord as Customer;
      const nextList = upsertById(customersRef.current, cust);
      customersRef.current = nextList;
      setCustomers(nextList);
      safeSetJSON('retail_pos_customers', nextList);

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'customer',
            description: `Conflict Resolved: ${cust.name}`,
            data: cust,
          });
        } else {
          try {
            await saveCustomerToCloud(cust, targetCloudStoreId);
            clearPendingSyncItemsForRecord('customer', cust.id);
          } catch {
            addPendingSyncItem({
              type: 'customer',
              description: `Conflict Resolved: ${cust.name}`,
              data: cust,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('customer', cust.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'customers', [cust]);
      }
    } else if (conflict.recordType === 'supplier') {
      const sup = resolvedRecord as Supplier;
      const nextList = upsertById(suppliersRef.current, sup);
      suppliersRef.current = nextList;
      setSuppliers(nextList);
      safeSetJSON('retail_pos_suppliers', nextList);

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'supplier',
            description: `Conflict Resolved: ${sup.name}`,
            data: sup,
          });
        } else {
          try {
            await saveSupplierToCloud(sup, targetCloudStoreId);
            clearPendingSyncItemsForRecord('supplier', sup.id);
          } catch {
            addPendingSyncItem({
              type: 'supplier',
              description: `Conflict Resolved: ${sup.name}`,
              data: sup,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('supplier', sup.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'suppliers', [sup]);
      }
    } else if (conflict.recordType === 'transaction') {
      const tx = resolvedRecord as Transaction;
      const nextList = upsertById(transactionsRef.current, tx);
      nextList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      transactionsRef.current = nextList;
      setTransactions(nextList);
      safeSetJSON('retail_pos_transactions', nextList);
      safeSetJSON('pos_store_sales', nextList);

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'sale',
            description: `Conflict Resolved Sale #${tx.receiptNumber}`,
            data: tx,
          });
        } else {
          try {
            await saveTransactionToCloud(tx, targetCloudStoreId);
            clearPendingSyncItemsForRecord('transaction', tx.id);
          } catch {
            addPendingSyncItem({
              type: 'sale',
              description: `Conflict Resolved Sale #${tx.receiptNumber}`,
              data: tx,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('transaction', tx.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'transactions', [tx]);
      }
    } else if (conflict.recordType === 'expense') {
      const exp = resolvedRecord as Expense;
      const nextList = upsertById(expensesRef.current, exp);
      nextList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      expensesRef.current = nextList;
      setExpenses(nextList);
      safeSetJSON('retail_pos_expenses', nextList);

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'expense',
            description: `Conflict Resolved Expense: ${exp.category}`,
            data: exp,
          });
        } else {
          try {
            await saveExpenseToCloud(exp, targetCloudStoreId);
            clearPendingSyncItemsForRecord('expense', exp.id);
          } catch {
            addPendingSyncItem({
              type: 'expense',
              description: `Conflict Resolved Expense: ${exp.category}`,
              data: exp,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('expense', exp.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'expenses', [exp]);
      }
    } else if (conflict.recordType === 'user') {
      const usr = resolvedRecord as User;
      const nextList = upsertById(allUsersRef.current, usr);
      allUsersRef.current = nextList;
      setAllUsers(nextList);
      safeSetJSON('retail_pos_users', nextList);
      safeSetJSON('pos_store_staff_users', nextList);
      if (currentUser.id === usr.id) {
        setCurrentUser(usr);
        safeSetJSON('retail_pos_active_user', usr);
      }

      if (shouldPushToCloud) {
        if (!canAutoSyncCloud()) {
          addPendingSyncItem({
            type: 'user',
            description: `Conflict Resolved Staff: ${usr.name}`,
            data: usr,
          });
        } else {
          try {
            await saveUserToCloud(usr, targetCloudStoreId);
            clearPendingSyncItemsForRecord('user', usr.id);
          } catch {
            addPendingSyncItem({
              type: 'user',
              description: `Conflict Resolved Staff: ${usr.name}`,
              data: usr,
            });
          }
        }
      } else {
        clearPendingSyncItemsForRecord('user', usr.id);
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'users', [usr]);
      }
    }

    resolvedConflictFingerprintsRef.current.add(conflict.fingerprint);
    safeSetJSON(
      RESOLVED_CONFLICT_FPS_STORAGE_KEY,
      Array.from(resolvedConflictFingerprintsRef.current).slice(-1000)
    );
    setSyncConflicts((prev) => {
      const remaining = prev.filter(
        (c) => c.id !== conflict.id && c.fingerprint !== conflict.fingerprint
      );
      if (remaining.length === 0) {
        setIsConflictModalOpen(false);
      }
      return remaining;
    });
  };

  // Bulk resolve all queued conflicts in one click ("Keep All Local" / "Keep All Server")
  // Applies one clean state commit per collection and one store-scoped batched cloud sync
  const handleResolveAllSyncConflicts = async (choice: 'local' | 'remote') => {
    const queue = [...syncConflicts];
    if (queue.length === 0) return;

    const targetCloudStoreId = effectiveCloudStoreId || undefined;
    const nowIso = new Date().toISOString();
    const shouldPushToCloud = choice === 'local';

    const applyMapUpdates = <T extends { id: string }>(
      baseList: T[],
      resolvedItems: T[]
    ): T[] => {
      const map = new Map<string, T>();
      (baseList || []).forEach((item) => {
        if (item?.id) map.set(item.id, item);
      });
      resolvedItems.forEach((item) => {
        if (item?.id) map.set(item.id, item);
      });
      return Array.from(map.values());
    };

    const resolvedProducts: Product[] = [];
    const resolvedCustomers: Customer[] = [];
    const resolvedSuppliers: Supplier[] = [];
    const resolvedTransactions: Transaction[] = [];
    const resolvedExpenses: Expense[] = [];
    const resolvedUsers: User[] = [];

    for (const conflict of queue) {
      const chosenBase = choice === 'remote' ? conflict.remoteRecord : conflict.localRecord;
      const resolvedRecord: any = shouldPushToCloud
        ? {
            ...chosenBase,
            updatedAt: nowIso,
            ...(conflict.recordType === 'transaction' ? { editedAt: nowIso } : {}),
          }
        : { ...chosenBase };

      if (
        conflict.recordType === 'product' &&
        !resolvedRecord.imageUrl &&
        conflict.localRecord?.imageUrl
      ) {
        resolvedRecord.imageUrl = conflict.localRecord.imageUrl;
      }

      if (conflict.recordType === 'product') {
        const prod = resolvedRecord as Product;
        unmarkProductDeletedLocally(prod.id);
        if (prod.imageUrl && prod.imageUrl.trim() !== '') {
          saveProductImageToIndexedDB(prod.id, prod.imageUrl);
        }
        resolvedProducts.push(prod);
      } else if (conflict.recordType === 'customer') {
        resolvedCustomers.push(resolvedRecord as Customer);
      } else if (conflict.recordType === 'supplier') {
        resolvedSuppliers.push(resolvedRecord as Supplier);
      } else if (conflict.recordType === 'transaction') {
        resolvedTransactions.push(resolvedRecord as Transaction);
      } else if (conflict.recordType === 'expense') {
        resolvedExpenses.push(resolvedRecord as Expense);
      } else if (conflict.recordType === 'user') {
        resolvedUsers.push(resolvedRecord as User);
      }

      resolvedConflictFingerprintsRef.current.add(conflict.fingerprint);
    }

    safeSetJSON(
      RESOLVED_CONFLICT_FPS_STORAGE_KEY,
      Array.from(resolvedConflictFingerprintsRef.current).slice(-1000)
    );

    // 1. Single clean state & local storage update per affected collection
    if (resolvedProducts.length > 0) {
      const nextList = applyMapUpdates(productsRef.current, resolvedProducts);
      productsRef.current = nextList;
      setProducts(nextList);
      safeSetJSON('retail_pos_products', nextList);
      try {
        saveToIDB(resolveTenantStorageKey('retail_pos_products'), nextList);
      } catch {}
    }

    if (resolvedCustomers.length > 0) {
      const nextList = applyMapUpdates(customersRef.current, resolvedCustomers);
      customersRef.current = nextList;
      setCustomers(nextList);
      safeSetJSON('retail_pos_customers', nextList);
    }

    if (resolvedSuppliers.length > 0) {
      const nextList = applyMapUpdates(suppliersRef.current, resolvedSuppliers);
      suppliersRef.current = nextList;
      setSuppliers(nextList);
      safeSetJSON('retail_pos_suppliers', nextList);
    }

    if (resolvedTransactions.length > 0) {
      const nextList = applyMapUpdates(transactionsRef.current, resolvedTransactions);
      nextList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      transactionsRef.current = nextList;
      setTransactions(nextList);
      safeSetJSON('retail_pos_transactions', nextList);
      safeSetJSON('pos_store_sales', nextList);
    }

    if (resolvedExpenses.length > 0) {
      const nextList = applyMapUpdates(expensesRef.current, resolvedExpenses);
      nextList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      expensesRef.current = nextList;
      setExpenses(nextList);
      safeSetJSON('retail_pos_expenses', nextList);
    }

    if (resolvedUsers.length > 0) {
      const nextList = applyMapUpdates(allUsersRef.current, resolvedUsers);
      allUsersRef.current = nextList;
      setAllUsers(nextList);
      safeSetJSON('retail_pos_users', nextList);
      safeSetJSON('pos_store_staff_users', nextList);
      const updatedCurrent = resolvedUsers.find((u) => u.id === currentUser.id);
      if (updatedCurrent) {
        setCurrentUser(updatedCurrent);
        safeSetJSON('retail_pos_active_user', updatedCurrent);
      }
    }

    // 2. Single coordinated cloud batch commit / pending queue update for the active store
    const targetsToClear: Array<{
      type:
        | 'product'
        | 'customer'
        | 'supplier'
        | 'sale'
        | 'expense'
        | 'user';
      recordId: string;
    }> = [];
    const itemsToQueueOffline: Array<{
      type:
        | 'product'
        | 'customer'
        | 'supplier'
        | 'sale'
        | 'expense'
        | 'user';
      description: string;
      data: any;
    }> = [];

    if (!shouldPushToCloud) {
      resolvedProducts.forEach((p) => targetsToClear.push({ type: 'product', recordId: p.id }));
      resolvedCustomers.forEach((c) => targetsToClear.push({ type: 'customer', recordId: c.id }));
      resolvedSuppliers.forEach((s) => targetsToClear.push({ type: 'supplier', recordId: s.id }));
      resolvedTransactions.forEach((tx) => targetsToClear.push({ type: 'sale', recordId: tx.id }));
      resolvedExpenses.forEach((e) => targetsToClear.push({ type: 'expense', recordId: e.id }));
      resolvedUsers.forEach((u) => targetsToClear.push({ type: 'user', recordId: u.id }));
      if (resolvedProducts.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'products', resolvedProducts);
      }
      if (resolvedCustomers.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'customers', resolvedCustomers);
      }
      if (resolvedSuppliers.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'suppliers', resolvedSuppliers);
      }
      if (resolvedTransactions.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'transactions', resolvedTransactions);
      }
      if (resolvedExpenses.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'expenses', resolvedExpenses);
      }
      if (resolvedUsers.length > 0) {
        finalizeRemoteConflictSyncState(targetCloudStoreId, 'users', resolvedUsers);
      }
    } else if (canAutoSyncCloud()) {
      const tasks: Array<Promise<void>> = [];

      if (resolvedProducts.length > 0) {
        tasks.push(
          batchSaveProductsToCloud(resolvedProducts, undefined, targetCloudStoreId)
            .then(() => {
              resolvedProducts.forEach((p) => targetsToClear.push({ type: 'product', recordId: p.id }));
            })
            .catch(() => {
              resolvedProducts.forEach((p) =>
                itemsToQueueOffline.push({
                  type: 'product',
                  description: `Bulk Conflict Resolved (Local): ${p.name}`,
                  data: p,
                })
              );
            })
        );
      }

      if (resolvedCustomers.length > 0) {
        tasks.push(
          batchSaveCustomersToCloud(resolvedCustomers, undefined, targetCloudStoreId)
            .then(() => {
              resolvedCustomers.forEach((c) => targetsToClear.push({ type: 'customer', recordId: c.id }));
            })
            .catch(() => {
              resolvedCustomers.forEach((c) =>
                itemsToQueueOffline.push({
                  type: 'customer',
                  description: `Bulk Conflict Resolved (Local): ${c.name}`,
                  data: c,
                })
              );
            })
        );
      }

      if (resolvedSuppliers.length > 0) {
        tasks.push(
          batchSaveSuppliersToCloud(resolvedSuppliers, undefined, targetCloudStoreId)
            .then(() => {
              resolvedSuppliers.forEach((s) => targetsToClear.push({ type: 'supplier', recordId: s.id }));
            })
            .catch(() => {
              resolvedSuppliers.forEach((s) =>
                itemsToQueueOffline.push({
                  type: 'supplier',
                  description: `Bulk Conflict Resolved (Local): ${s.name}`,
                  data: s,
                })
              );
            })
        );
      }

      if (resolvedTransactions.length > 0) {
        tasks.push(
          batchSaveTransactionsToCloud(resolvedTransactions, undefined, targetCloudStoreId)
            .then(() => {
              resolvedTransactions.forEach((tx) => targetsToClear.push({ type: 'sale', recordId: tx.id }));
            })
            .catch(() => {
              resolvedTransactions.forEach((tx) =>
                itemsToQueueOffline.push({
                  type: 'sale',
                  description: `Bulk Conflict Resolved Sale #${tx.receiptNumber}`,
                  data: tx,
                })
              );
            })
        );
      }

      if (resolvedExpenses.length > 0) {
        tasks.push(
          batchSaveExpensesToCloud(resolvedExpenses, undefined, targetCloudStoreId)
            .then(() => {
              resolvedExpenses.forEach((exp) => targetsToClear.push({ type: 'expense', recordId: exp.id }));
            })
            .catch(() => {
              resolvedExpenses.forEach((exp) =>
                itemsToQueueOffline.push({
                  type: 'expense',
                  description: `Bulk Conflict Resolved Expense: ${exp.category}`,
                  data: exp,
                })
              );
            })
        );
      }

      if (resolvedUsers.length > 0) {
        tasks.push(
          bulkUploadUsersToCloud(resolvedUsers, targetCloudStoreId)
            .then(() => {
              resolvedUsers.forEach((u) => targetsToClear.push({ type: 'user', recordId: u.id }));
            })
            .catch(() => {
              resolvedUsers.forEach((u) =>
                itemsToQueueOffline.push({
                  type: 'user',
                  description: `Bulk Conflict Resolved Staff: ${u.name}`,
                  data: u,
                })
              );
            })
        );
      }

      await Promise.all(tasks);
      if (targetsToClear.length > 0) {
        setLastSyncedTime(new Date().toLocaleTimeString());
        setCloudSyncStatus('synced');
      }
    } else {
      resolvedProducts.forEach((p) =>
        itemsToQueueOffline.push({
          type: 'product',
          description: `Bulk Conflict Resolved (Local): ${p.name}`,
          data: p,
        })
      );
      resolvedCustomers.forEach((c) =>
        itemsToQueueOffline.push({
          type: 'customer',
          description: `Bulk Conflict Resolved (Local): ${c.name}`,
          data: c,
        })
      );
      resolvedSuppliers.forEach((s) =>
        itemsToQueueOffline.push({
          type: 'supplier',
          description: `Bulk Conflict Resolved (Local): ${s.name}`,
          data: s,
        })
      );
      resolvedTransactions.forEach((tx) =>
        itemsToQueueOffline.push({
          type: 'sale',
          description: `Bulk Conflict Resolved Sale #${tx.receiptNumber}`,
          data: tx,
        })
      );
      resolvedExpenses.forEach((exp) =>
        itemsToQueueOffline.push({
          type: 'expense',
          description: `Bulk Conflict Resolved Expense: ${exp.category}`,
          data: exp,
        })
      );
      resolvedUsers.forEach((u) =>
        itemsToQueueOffline.push({
          type: 'user',
          description: `Bulk Conflict Resolved Staff: ${u.name}`,
          data: u,
        })
      );
    }

    if (targetsToClear.length > 0) {
      clearPendingSyncItemsBatch(targetsToClear);
    }
    if (itemsToQueueOffline.length > 0) {
      addPendingSyncItemsBatch(itemsToQueueOffline);
    }

    addSyncHistoryEntry({
      operation: shouldPushToCloud ? 'full_upload' : 'cloud_pull',
      status: itemsToQueueOffline.length > 0 && targetsToClear.length > 0 ? 'partial' : 'success',
      syncedCount: shouldPushToCloud ? targetsToClear.length : queue.length,
      failedCount: itemsToQueueOffline.length,
      summary: shouldPushToCloud
        ? `Bulk resolved ${queue.length} conflicts using Keep All Local.`
        : `Bulk resolved ${queue.length} conflicts using Keep All Server.`,
    });

    const resolvedIds = new Set(queue.map((c) => c.id));
    const resolvedFps = new Set(queue.map((c) => c.fingerprint));
    setSyncConflicts((prev) => {
      const remaining = prev.filter((c) => !resolvedIds.has(c.id) && !resolvedFps.has(c.fingerprint));
      if (remaining.length === 0) {
        setIsConflictModalOpen(false);
      }
      return remaining;
    });
    setBackupBanner({
      type: itemsToQueueOffline.length > 0 ? 'info' : 'success',
      message: shouldPushToCloud
        ? itemsToQueueOffline.length > 0
          ? `Kept local versions for ${queue.length} conflicts (${itemsToQueueOffline.length} queued for sync when online).`
          : `Kept local versions for all ${queue.length} conflicts and synced in batch to store cloud.`
        : `Applied server versions for all ${queue.length} conflicts.`,
    });
    setTimeout(() => setBackupBanner(null), 4000);
  };

  // State to track if user dismissed the top emergency recovery banner
  const [dismissedRecoveryBanner, setDismissedRecoveryBanner] = useState(false);

  const largestRecoverableBackup = useMemo(() => {
    if (dismissedRecoveryBanner || products.length >= 50) return null;
    try {
      const backups = findRecoverableBackups();
      return backups.find((b) => b.productsCount > products.length && b.productsCount > 50) || null;
    } catch {
      return null;
    }
  }, [dismissedRecoveryBanner, products.length]);

  // Emergency Catalog Rollback Handler: restores products and associated collections from local snapshots
  // Emergency Catalog Rollback Handler: restores products and associated collections from local snapshots
  const handleRestoreEmergencyBackup = async (sourceKey?: string): Promise<boolean> => {
    try {
      const backups = findRecoverableBackups();
      const target = sourceKey
        ? backups.find((b) => b.key === sourceKey)
        : backups.find((b) => b.productsCount > products.length) || backups[0];

      // Retrieve full data checking IndexedDB first (which has no 5MB limit)
      const fullBackupData = target ? await getBackupDataByKey(target.key) : null;
      const dataPayload = fullBackupData?.data || fullBackupData || target?.data;

      if (!dataPayload) {
        setBackupBanner({
          type: 'error',
          message: 'No recoverable emergency backups found in browser storage.',
        });
        setTimeout(() => setBackupBanner(null), 5000);
        return false;
      }

      const restoredProducts: Product[] = normalizeProductsList(dataPayload.products || []);
      const restoredSales: Transaction[] = normalizeTransactionsList(
        dataPayload.transactions || dataPayload.sales || []
      );
      const restoredCustomers: Customer[] = dataPayload.customers || [];
      const restoredSuppliers: Supplier[] = dataPayload.suppliers || [];
      const restoredExpenses: Expense[] = normalizeExpensesList(dataPayload.expenses || []);
      const restoredUsers: User[] = normalizeUsersList(
        dataPayload.allUsers || dataPayload.staff || []
      );

      if (restoredProducts.length > 0) {
        setProducts(restoredProducts);
        safeSetJSON('retail_pos_products', restoredProducts);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_products'), restoredProducts);
        } catch {}
        protectLargestBackup(restoredProducts, restoredSales, restoredCustomers, restoredSuppliers, restoredExpenses, restoredUsers);
      }
      if (restoredSales.length > 0) {
        setTransactions(restoredSales);
        safeSetJSON('retail_pos_transactions', restoredSales);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_transactions'), restoredSales);
        } catch {}
      }
      if (restoredCustomers.length > 0) {
        setCustomers(restoredCustomers);
        safeSetJSON('retail_pos_customers', restoredCustomers);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_customers'), restoredCustomers);
        } catch {}
      }
      if (restoredSuppliers.length > 0) {
        setSuppliers(restoredSuppliers);
        safeSetJSON('retail_pos_suppliers', restoredSuppliers);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_suppliers'), restoredSuppliers);
        } catch {}
      }
      if (restoredExpenses.length > 0) {
        setExpenses(restoredExpenses);
        safeSetJSON('retail_pos_expenses', restoredExpenses);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_expenses'), restoredExpenses);
        } catch {}
      }
      if (restoredUsers.length > 0) {
        setAllUsers(restoredUsers);
        safeSetJSON('retail_pos_users', restoredUsers);
        try {
          await saveToIDB(resolveTenantStorageKey('retail_pos_users'), restoredUsers);
        } catch {}
      }

      // Automatically publish restored catalog to Cloud Firestore if Google auth is ready
      if (restoredProducts.length > 0 && canAutoSyncCloud()) {
        batchSaveProductsToCloud(restoredProducts)
          .then((count) => {
            console.log(`[Cloud Sync] Automatically uploaded all ${count} restored products to Cloud Firestore!`);
            setCloudSyncStatus('synced');
            setLastSyncedTime(new Date().toLocaleTimeString());
          })
          .catch((e) => console.warn('[Cloud Sync] Auto-push after restore notice:', e));
      }

      setBackupBanner({
        type: 'success',
        message: `✨ Successfully restored ${restoredProducts.length} items & ${restoredSales.length} sales from ${target?.label || 'emergency backup'}! Persisted safely to IndexedDB and Cloud Firestore.`,
      });
      setTimeout(() => setBackupBanner(null), 8000);
      setDismissedRecoveryBanner(true);
      return true;
    } catch (err: any) {
      setBackupBanner({
        type: 'error',
        message: `Failed to restore emergency backup: ${err.message || 'Unknown error'}`,
      });
      setTimeout(() => setBackupBanner(null), 5000);
      return false;
    }
  };

  // Derive Cloud Connection Status cleanly from local state & quota without startup Firestore reads or timers
  useEffect(() => {
    if (!isFirebaseAuthReady || !isIdbProductsHydrated) return;
    if (isCloudQuotaExceeded || getIsQuotaExceeded()) {
      setCloudSyncStatus('quota_exceeded');
      return;
    }
    if (!isCloudAuthReady || !getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setCloudSyncStatus('offline');
      return;
    }
    const activeSid = isOwnerAccount ? (effectiveCloudStoreId || firebaseUser?.uid) : effectiveCloudStoreId;
    const hasLocalStoreCache = Boolean(
      productsRef.current.length > 0 ||
        (activeSid && hasLocalCacheMarker(activeSid, 'products')) ||
        isFirestoreConnectionRecentlyVerified(firebaseUser?.uid)
    );
    if (hasLocalStoreCache || isCloudAuthReady) {
      setCloudSyncStatus('synced');
      setLastSyncedTime((prev) => prev || new Date().toLocaleTimeString());
    }
  }, [isFirebaseAuthReady, isCloudAuthReady, isCloudQuotaExceeded, firebaseUser?.uid, effectiveCloudStoreId, isIdbProductsHydrated, isOwnerAccount, isNetworkOnlineForListeners]);

  // Sensitive Action Role Authorization & Audit Trail State
  const [auditLogs, setAuditLogs] = useState<SensitiveActionLog[]>(() =>
    loadAuditLogsFromStorage()
  );
  const [roleAuthRequest, setRoleAuthRequest] = useState<RoleAuthorizationRequest | null>(null);

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    saveAuditLogsToStorage(auditLogs);
  }, [auditLogs, isClientDemoMode]);

  const handleRecordAuditLog = (log: SensitiveActionLog) => {
    setAuditLogs((prev) => [log, ...prev]);
    if (canAutoSyncCloud()) {
      saveAuditLogToCloud(log).catch((err) =>
        console.warn('Could not sync audit log to cloud:', err)
      );
    }
  };

  // Barcode Scanner Activity & Staff Scans Audit Log State
  const [scanLogs, setScanLogs] = useState<BarcodeScanLog[]>(() =>
    safeGetJSON(
      'retail_pos_barcode_scan_logs',
      isClientDemoScope(getActiveTenantStoreId()) ? INITIAL_BARCODE_SCAN_LOGS : []
    )
  );

  useEffect(() => {
    if (!hasHydratedCoreFromIdbRef.current && !isClientDemoMode) return;
    safeSetJSON('retail_pos_barcode_scan_logs', scanLogs);
  }, [scanLogs, isClientDemoMode]);

  const handleRecordScanLog = (log: BarcodeScanLog) => {
    setScanLogs((prev) => [log, ...prev].slice(0, 1000));
  };

  const handleClearScanLogs = () => {
    setScanLogs([]);
    safeSetJSON('retail_pos_barcode_scan_logs', []);
  };

  // Worker & PIN Auth Handlers
  const handleAddUser = (newUser: User) => {
    if (!isShopOwner) {
      blockRestrictedWorkerAction('cannot add staff accounts');
      return;
    }
    if (findDuplicateWorker(newUser, allUsersRef.current)) {
      return;
    }
    const roles = getUserRoles(newUser);
    const nowIso = new Date().toISOString();
    const sanitizedUser: User = {
      ...newUser,
      roles: newUser.roles && newUser.roles.length > 0 ? newUser.roles : roles,
      assignedRoles: newUser.roles && newUser.roles.length > 0 ? newUser.roles : roles,
      updatedAt: newUser.updatedAt || nowIso,
    };
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    setAllUsers((prev) => {
      if (findDuplicateWorker(sanitizedUser, prev)) return prev;
      const updated = [...prev, sanitizedUser];
      safeSetJSON('retail_pos_users', updated);
      if (targetStoreId) {
        cacheTenantArrayLocally('retail_pos_users', targetStoreId, updated, 'users');
      }
      return updated;
    });
    if (canAutoSyncCloud()) {
      saveUserToCloud(sanitizedUser, targetStoreId)
        .then(() => {
          clearPendingSyncItemsForRecord('user', sanitizedUser.id);
        })
        .catch(() => {
          addPendingSyncItem({ type: 'user', description: `Add Staff: ${sanitizedUser.name}`, data: sanitizedUser });
        });
    } else {
      addPendingSyncItem({ type: 'user', description: `Add Staff: ${sanitizedUser.name}`, data: sanitizedUser });
    }
  };

  const workerAutoSaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const workerAutoSaveResolversRef = useRef<
    Map<string, Array<(status: 'saved' | 'queued' | 'error') => void>>
  >(new Map());

  const handleUpdateUser = (
    updatedUser: User,
    options?: { immediate?: boolean }
  ): Promise<'saved' | 'queued' | 'error'> => {
    if (!isShopOwner) {
      blockRestrictedWorkerAction('cannot modify staff accounts or permissions');
      return Promise.resolve('error');
    }
    const roles = getUserRoles(updatedUser);
    const sanitizedUser: User = {
      ...updatedUser,
      roles: updatedUser.roles && updatedUser.roles.length > 0 ? updatedUser.roles : roles,
      assignedRoles: updatedUser.roles && updatedUser.roles.length > 0 ? updatedUser.roles : roles,
      ...(updatedUser.financialPermissions
        ? { financialPermissions: { ...updatedUser.financialPermissions } }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    const prevList = allUsersRef.current.length > 0 ? allUsersRef.current : allUsers;
    const nextList = prevList.some((u) => u.id === sanitizedUser.id)
      ? prevList.map((u) => (u.id === sanitizedUser.id ? sanitizedUser : u))
      : [...prevList, sanitizedUser];
    allUsersRef.current = nextList;
    setAllUsers(nextList);
    safeSetJSON('retail_pos_users', nextList);
    safeSetJSON('pos_store_staff_users', nextList);
    if (targetStoreId) {
      cacheTenantArrayLocally('retail_pos_users', targetStoreId, nextList, 'users');
    }
    // Immediately invalidate per-session worker permission cache (does not clear IndexedDB queues)
    invalidateSessionWorkerCache(targetStoreId, sanitizedUser.id, sanitizedUser.email);
    if (currentUser.id === sanitizedUser.id) {
      currentUserRef.current = sanitizedUser;
      setCurrentUser(sanitizedUser);
      safeSetJSON('retail_pos_active_user', sanitizedUser);
    }

    const existingTimer = workerAutoSaveTimersRef.current.get(sanitizedUser.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      workerAutoSaveTimersRef.current.delete(sanitizedUser.id);
    }

    const flushResolvers = (status: 'saved' | 'queued' | 'error') => {
      const pending = workerAutoSaveResolversRef.current.get(sanitizedUser.id) || [];
      workerAutoSaveResolversRef.current.delete(sanitizedUser.id);
      pending.forEach((resolveFn) => resolveFn(status));
    };

    const runCloudWrite = async () => {
      const latestUser =
        (allUsersRef.current || []).find((u) => u.id === sanitizedUser.id) || sanitizedUser;
      if (!canAutoSyncCloud()) {
        addPendingSyncItem({
          type: 'user',
          description: `Update Staff: ${latestUser.name}`,
          data: latestUser,
        });
        flushResolvers('queued');
        return;
      }
      try {
        await saveUserToCloud(latestUser, targetStoreId);
        clearPendingSyncItemsForRecord('user', latestUser.id);
        invalidateSessionWorkerCache(targetStoreId, latestUser.id, latestUser.email);
        flushResolvers('saved');
      } catch {
        // Non-fatal background sync error: keep optimistic local state & queue offline
        addPendingSyncItem({
          type: 'user',
          description: `Update Staff: ${latestUser.name}`,
          data: latestUser,
        });
        flushResolvers('queued');
      }
    };

    return new Promise<'saved' | 'queued' | 'error'>((resolve) => {
      const prevResolvers = workerAutoSaveResolversRef.current.get(sanitizedUser.id) || [];
      workerAutoSaveResolversRef.current.set(sanitizedUser.id, [...prevResolvers, resolve]);

      if (options?.immediate) {
        void runCloudWrite();
      } else {
        const timer = setTimeout(() => {
          workerAutoSaveTimersRef.current.delete(sanitizedUser.id);
          void runCloudWrite();
        }, 300);
        workerAutoSaveTimersRef.current.set(sanitizedUser.id, timer);
      }
    });
  };

  const handleDeleteUser = (userId: string) => {
    if (!isShopOwner) {
      blockRestrictedWorkerAction('cannot delete staff accounts');
      return;
    }
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    setAllUsers((prev) => {
      const remaining = prev.filter((u) => u.id !== userId);
      safeSetJSON('retail_pos_users', remaining);
      if (targetStoreId) {
        cacheTenantArrayLocally('retail_pos_users', targetStoreId, remaining, 'users');
      }
      return remaining;
    });
    // If the active user was deleted, switch to the first remaining user safely
    if (currentUser.id === userId) {
      const remainingUser = allUsers.find((u) => u.id !== userId);
      if (remainingUser) {
        setCurrentUser(remainingUser);
        safeSetJSON('retail_pos_active_user', remainingUser);
      }
    }
    if (canAutoSyncCloud()) {
      deleteUserFromCloud(userId, targetStoreId).catch((err) =>
        console.warn('Could not delete user from cloud:', err)
      );
    } else if (!isClientDemoMode) {
      addPendingSyncItem({
        type: 'user',
        storeId: targetStoreId,
        description: `Remove Staff: ${userId}`,
        data: { id: userId, _deleted: true },
      });
    }
  };

  const handleLoginSuccess = (user: User) => {
    const resolvedUser = isStaffInviteModeActive
      ? sanitizeWorkerAsCashierSessionUser(user)
      : user;
    const resolvedIsOwner = !isStaffInviteModeActive && isShopOwnerRole(resolvedUser);
    setManualWorkerSessionActive(!resolvedIsOwner);
    setCurrentUser(resolvedUser);
    safeSetJSON('retail_pos_active_user', resolvedUser);
    setPinModalTargetUser(null);
    setIsTerminalLocked(false);
    setTemporarilyUnlockedTabs(new Set());
    if (!canUserAccessTab(resolvedUser, activeTab as TabKey, resolvedIsOwner)) {
      if (isOwnerOnlyFinancialTab(activeTab as TabKey)) {
        notifyOwnerAccessRequired(activeTab as AppTab);
      }
      setActiveTab(getAllowedWorkerHomeTab(resolvedUser));
    }
  };

  const handleVerifyStaffPinLogin = async ({
    workerName,
    pin,
  }: {
    workerName: string;
    pin: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const targetStoreId = pendingStaffInvite?.storeId || staffInviteLockStoreId || '';
    const targetStoreName = pendingStaffInvite?.storeName || displayedStoreName || 'Store Workspace';
    if (!targetStoreId) {
      return { ok: false, error: 'Missing store invite ID. Please open the invite link shared by the shop owner.' };
    }

    const cleanNameCheck = workerName.trim();
    const cleanPinCheck = pin.trim();
    if (!cleanNameCheck) {
      return { ok: false, error: 'Please enter your Worker Name, Phone Number, or Email as registered by the shop owner.' };
    }
    if (!/^\d{4}$/.test(cleanPinCheck)) {
      return { ok: false, error: 'Please enter your 4-digit numeric Staff PIN.' };
    }

    let candidateUsers = readCachedLocalArray<User>('retail_pos_users', targetStoreId);
    if (candidateUsers.length === 0 && activeCloudStoreId === targetStoreId && allUsersRef.current.length > 0) {
      candidateUsers = allUsersRef.current;
    }

    let verifiedUser: User | undefined;
    let resolvedRoster: User[] = candidateUsers;

    if (candidateUsers.length > 0) {
      const localCheck = verifyWorkerPinInRoster({
        users: candidateUsers,
        workerName: cleanNameCheck,
        pin: cleanPinCheck,
        preferredWorkerId: pendingStaffInvite?.workerId,
      });
      if (localCheck.ok && localCheck.user) {
        verifiedUser = localCheck.user;
      } else if (typeof navigator === 'undefined' || navigator.onLine) {
        // Local cache may be stale (e.g. newly added worker or updated PIN); refresh from Firestore
        const cloudCheck = await verifyWorkerPinDirectlyFromCloud({
          storeId: targetStoreId,
          workerName: cleanNameCheck,
          pin: cleanPinCheck,
          preferredWorkerId: pendingStaffInvite?.workerId,
        });
        if (cloudCheck.ok && cloudCheck.user) {
          verifiedUser = cloudCheck.user;
          resolvedRoster = cloudCheck.roster;
        } else if (cloudCheck.roster.length > 0) {
          return { ok: false, error: cloudCheck.error || localCheck.error };
        } else {
          return { ok: false, error: localCheck.error || cloudCheck.error };
        }
      } else {
        return { ok: false, error: localCheck.error };
      }
    } else {
      const cloudCheck = await verifyWorkerPinDirectlyFromCloud({
        storeId: targetStoreId,
        workerName: cleanNameCheck,
        pin: cleanPinCheck,
        preferredWorkerId: pendingStaffInvite?.workerId,
      });
      if (!cloudCheck.ok || !cloudCheck.user) {
        return { ok: false, error: cloudCheck.error };
      }
      verifiedUser = cloudCheck.user;
      resolvedRoster = cloudCheck.roster;
    }

    if (!verifiedUser) {
      return { ok: false, error: 'Could not verify Worker Name and 4-digit PIN.' };
    }

    // Persist the verified staff roster locally under targetStoreId BEFORE switching scope
    if (resolvedRoster.length > 0) {
      cacheTenantArrayLocally('retail_pos_users', targetStoreId, resolvedRoster, 'users');
    }

    const resolvedStaffUser = sanitizeWorkerAsCashierSessionUser(verifiedUser);
    const nextPinSession: StaffPinSession = {
      storeId: targetStoreId,
      storeName: targetStoreName,
      workerId: resolvedStaffUser.id,
      workerName: resolvedStaffUser.name,
      role: resolvedStaffUser.role,
      signedInAt: new Date().toISOString(),
    };
    saveStaffPinSession(nextPinSession);
    setStaffPinSession(nextPinSession);
    // Enforce single shared storeId from staff invite/PIN session (clear any stale owner branch selection)
    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setStaffInviteLockStoreId(targetStoreId);
    setStaffInviteLockStoreIdState(targetStoreId);
    setVerifiedStaffStoreId(targetStoreId);
    setStaffAuthError(null);
    clearPendingStaffInvite();
    setPendingStaffInvite(null);
    clearStaffInviteUrlParams();

    prevTenantScopeRef.current = targetStoreId;
    reloadAppStateForTenantScope(targetStoreId, false);
    if (resolvedRoster.length > 0) {
      allUsersRef.current = resolvedRoster;
      setAllUsersState(resolvedRoster);
      safeSetJSON('retail_pos_users', resolvedRoster);
    }
    setCurrentUser(resolvedStaffUser);
    safeSetJSON('retail_pos_active_user', resolvedStaffUser);
    setIsTerminalLocked(false);
    if (!hasTabPermission(resolvedStaffUser, 'pos')) {
      if (
        hasRole(resolvedStaffUser, 'Inventory Staff') ||
        hasRole(resolvedStaffUser, 'Storekeeper') ||
        hasRole(resolvedStaffUser, 'Stock Ins Role') ||
        hasRole(resolvedStaffUser, 'Stock Setup Role')
      ) {
        setActiveTab('inventory');
      } else if (hasRole(resolvedStaffUser, 'Expenses Role')) {
        setActiveTab('expenses');
      } else {
        setActiveTab('pos');
      }
    } else {
      setActiveTab('pos');
    }

    // Authenticate PIN session with Firebase Anonymous Auth + register staff_sessions/{uid}
    // before flushing any offline queued records, while hydrating catalog/profile locally.
    const anonSessionPromise =
      getIsOnline() && !getIsQuotaExceeded()
        ? registerPinStaffSessionInCloud(targetStoreId, resolvedStaffUser, {
            signedInAt: nextPinSession.signedInAt,
            force: true,
          })
            .then((regRes) => {
              if (!regRes.authenticated && regRes.errorCode === 'auth/operation-not-allowed') {
                pushActivityAlert(
                  'warning',
                  'Enable Anonymous Auth for Cloud Sync',
                  'Enable Authentication -> Sign-in method -> Anonymous in Firebase Console so PIN workers can upload sales.'
                );
              }
              return regRes.authenticated;
            })
            .catch(() => false)
        : Promise.resolve(false);

    // Immediately hydrate store catalog, store profile & settings locally for offline use (bounded 2.5s await, then continues in background)
    const hydrationPromise = hydrateStoreCatalogForPinSession(targetStoreId)
      .then((hydrated) => {
        applyPinHydratedData(targetStoreId, hydrated);
        return true;
      })
      .catch(() => false);
    await Promise.race([
      Promise.all([anonSessionPromise, hydrationPromise]),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2500)),
    ]);

    return { ok: true };
  };

  const handleClearStaffInviteMode = () => {
    clearPendingStaffInvite();
    setPendingStaffInvite(null);
    clearStaffPinSession();
    setStaffPinSession(null);
    clearStaffInviteLockStoreId();
    setStaffInviteLockStoreIdState(null);
    setVerifiedStaffStoreId(null);
    setStaffAuthError(null);
    clearStaffInviteUrlParams();
  };

  const performFullSignOut = async () => {
    const activePinStoreToRevoke = staffPinSession?.storeId || effectiveCloudStoreId || undefined;
    setAllowOfflineOwnerMode(false);
    setIsClientDemoMode(false);
    setAuthRedirectError(null);
    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setCachedCloudSession(null);
    setStoreProfile(null);
    safeSetJSON(CACHED_CLOUD_SESSION_KEY, undefined);
    safeSetJSON('rofani_pos_store_profile', undefined);
    await revokePinStaffSessionInCloud(activePinStoreToRevoke).catch(() => {});
    clearStaffPinSession();
    setStaffPinSession(null);
    clearStaffInviteLockStoreId();
    setStaffInviteLockStoreIdState(null);
    clearPendingStaffInvite();
    setPendingStaffInvite(null);
    setVerifiedStaffStoreId(null);
    setStaffAuthError(null);
    clearStaffInviteUrlParams();
    try {
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (url.searchParams.has('demo')) {
          url.searchParams.delete('demo');
          window.history.replaceState({}, '', url.toString());
        }
      }
    } catch {}
    await clearAllCachedAuthFlags();
    prevTenantScopeRef.current = UNAUTHENTICATED_SCOPE_ID;
    reloadAppStateForTenantScope(UNAUTHENTICATED_SCOPE_ID, false);
    await signOutFromCloud();
  };

  const handleUpdateMasterPin = async (newPin: string) => {
    const cleanPin = (newPin || '').trim();
    if (cleanPin.length < 4) {
      throw new Error('Master PIN must be at least 4 characters.');
    }

    const prevPin = (masterPin || '').trim();
    const nowIso = new Date().toISOString();

    setMasterPin(cleanPin);
    safeSetJSON('retail_pos_master_pin', cleanPin);
    safeSetJSON('rofani_app_pin', cleanPin);

    setStoreProfile((prev) => {
      if (!prev) return prev;
      const updated: StoreSubscriptionProfile = {
        ...prev,
        masterPin: cleanPin,
        masterPinUpdatedAt: nowIso,
        updatedAt: nowIso,
      };
      safeSetJSON('rofani_pos_store_profile', updated);
      return updated;
    });

    // Invalidate any stale/default PIN ('1234' or previous Master PIN) on owner/admin shell user records
    const updatedOwnerUsersToSync: User[] = [];
    setAllUsers((prevUsers) => {
      let changed = false;
      const nextUsers = prevUsers.map((u) => {
        const uPin = (u.pin || '').trim();
        if (
          (isProtectedOwnerAccount(u) || u.id === 'usr-owner' || u.id === 'usr-1') &&
          (uPin === '1234' || (prevPin && uPin === prevPin) || !uPin)
        ) {
          changed = true;
          const nextUser: User = { ...u, pin: cleanPin, updatedAt: nowIso };
          updatedOwnerUsersToSync.push(nextUser);
          return nextUser;
        }
        return u;
      });
      return changed ? nextUsers : prevUsers;
    });

    if (currentUser && (isProtectedOwnerAccount(currentUser) || currentUser.id === 'usr-owner' || currentUser.id === 'usr-1')) {
      const curPin = (currentUser.pin || '').trim();
      if (curPin === '1234' || (prevPin && curPin === prevPin) || !curPin) {
        const nextCur: User = { ...currentUser, pin: cleanPin, updatedAt: nowIso };
        setCurrentUser(nextCur);
        safeSetJSON('retail_pos_active_user', nextCur);
      }
    }

    if (!canAutoSyncCloud()) {
      if (!isClientDemoMode) {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: effectiveCloudStoreId || undefined,
          description: 'Master PIN / Security Update',
          data: {
            id: 'security',
            collection: 'store_settings',
            settingId: 'security',
            payload: {
              masterPin: cleanPin,
              requirePinOnStartup,
              biometricUnlockEnabled,
              recoveryEmail: ownerRecoveryEmail,
              emergencyKey: emergencyRecoveryKey,
            },
          },
        });
        updatedOwnerUsersToSync.forEach((u) => {
          addPendingSyncItem({
            type: 'user',
            storeId: effectiveCloudStoreId || undefined,
            description: `Update Owner PIN: ${u.name}`,
            data: u,
          });
        });
      }
      return;
    }
    try {
      const extraCfg: Partial<StoreSecurityConfig> = {
        requirePinOnStartup,
        biometricUnlockEnabled,
        recoveryEmail: ownerRecoveryEmail,
        emergencyKey: emergencyRecoveryKey,
      };
      await saveStoreMasterPinToCloud(cleanPin, effectiveCloudStoreId || undefined, extraCfg);
      if (primaryCloudStoreId && primaryCloudStoreId !== effectiveCloudStoreId) {
        await saveStoreMasterPinToCloud(cleanPin, primaryCloudStoreId, extraCfg).catch(() => {});
      }
      if (updatedOwnerUsersToSync.length > 0) {
        await Promise.all(
          updatedOwnerUsersToSync.map((u) =>
            saveUserToCloud(u, effectiveCloudStoreId || undefined).catch(() => {})
          )
        );
      }
    } catch (err) {
      console.warn('Could not sync master PIN to cloud:', err);
      throw err;
    }
  };

  const handleResetAdminPin = async (newPin: string, targetUserId: string) => {
    setAllUsers((prev) => {
      const updated = prev.map((u) => {
        if (u.id === targetUserId) {
          const userRoles = Array.from(new Set([...(u.roles || []), 'Admin' as Role]));
          return {
            ...u,
            pin: newPin,
            role: 'Admin' as Role,
            roles: userRoles,
            permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
          };
        }
        return u;
      });
      safeSetJSON('retail_pos_users', updated);
      return updated;
    });

    const target = allUsers.find((u) => u.id === targetUserId);
    if (target) {
      const updatedUser: User = {
        ...target,
        pin: newPin,
        role: 'Admin',
        roles: Array.from(new Set([...(target.roles || []), 'Admin' as Role])),
        permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
      };
      if (currentUser.id === targetUserId) {
        setCurrentUser(updatedUser);
        safeSetJSON('retail_pos_active_user', updatedUser);
      }
      if (canAutoSyncCloud()) {
        try {
          await saveUserToCloud(updatedUser, effectiveCloudStoreId || undefined);
        } catch (err) {
          console.warn('Could not sync reset admin PIN to cloud:', err);
        }
      } else {
        addPendingSyncItem({ type: 'user', description: `Reset Admin PIN: ${updatedUser.name}`, data: updatedUser });
      }
    }
  };

  const handleToggleRequirePinOnStartup = async (require: boolean) => {
    setRequirePinOnStartup(require);
    safeSetJSON('retail_pos_require_pin_startup', require);
    if (!canAutoSyncCloud()) {
      if (!isClientDemoMode) {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: effectiveCloudStoreId || undefined,
          description: 'Security Setting: Require PIN',
          data: {
            id: 'security',
            collection: 'store_settings',
            settingId: 'security',
            payload: {
              requirePinOnStartup: require,
              biometricUnlockEnabled,
              masterPin,
              recoveryEmail: ownerRecoveryEmail,
              emergencyKey: emergencyRecoveryKey,
            },
          },
        });
      }
      return;
    }
    try {
      const payload: StoreSecurityConfig = {
        requirePinOnStartup: require,
        biometricUnlockEnabled,
        masterPin,
        recoveryEmail: ownerRecoveryEmail,
        emergencyKey: emergencyRecoveryKey,
      };
      await saveStoreSecurityToCloud(payload, effectiveCloudStoreId || undefined);
      if (primaryCloudStoreId && primaryCloudStoreId !== effectiveCloudStoreId) {
        await saveStoreSecurityToCloud(payload, primaryCloudStoreId).catch(() => {});
      }
    } catch (err) {
      console.warn('Could not sync security settings to cloud:', err);
    }
  };

  const handleChangePasswordOrPin = async ({
    currentPin,
    newPin,
  }: {
    currentPin: string;
    newPin: string;
  }) => {
    const cleanCurrent = (currentPin || '').trim();
    const cleanNew = (newPin || '').trim();
    const adminUser =
      allUsers.find((u) => hasRole(u, 'Admin')) || allUsers[0];
    const validMaster = (masterPin || '').trim();
    const rawAdminPin = (adminUser?.pin || '').trim();
    const validAdminPin =
      rawAdminPin && (rawAdminPin !== '1234' || validMaster === '1234') ? rawAdminPin : '';
    const isVerifiedOwnerGoogleSession = Boolean(
      firebaseUser?.emailVerified && (isOwnerAccount || isSuperAdminEmail(firebaseUser.email))
    );

    if (
      !isVerifiedOwnerGoogleSession &&
      (!cleanCurrent ||
        ((!validMaster || cleanCurrent !== validMaster) &&
          (!validAdminPin || cleanCurrent !== validAdminPin)))
    ) {
      throw new Error('Current Password / Admin PIN does not match.');
    }
    if (
      isVerifiedOwnerGoogleSession &&
      (validMaster || validAdminPin) &&
      (!cleanCurrent ||
        ((!validMaster || cleanCurrent !== validMaster) &&
          (!validAdminPin || cleanCurrent !== validAdminPin)))
    ) {
      throw new Error('Current Password / Admin PIN does not match.');
    }
    if (cleanNew.length < 4) {
      throw new Error('New Password / PIN must be at least 4 characters.');
    }

    await handleUpdateMasterPin(cleanNew);

    if (adminUser) {
      const updatedAdmin: User = {
        ...adminUser,
        pin: cleanNew,
        updatedAt: new Date().toISOString(),
      };
      setAllUsers((prev) => prev.map((u) => (u.id === adminUser.id ? updatedAdmin : u)));
      if (currentUser.id === adminUser.id) {
        setCurrentUser(updatedAdmin);
        safeSetJSON('retail_pos_active_user', updatedAdmin);
      }
      if (canAutoSyncCloud()) {
        await saveUserToCloud(updatedAdmin, effectiveCloudStoreId || undefined).catch(() => {});
      }
    }
  };

  const handleToggleBiometricUnlock = async (enabled: boolean) => {
    setBiometricUnlockEnabled(enabled);
    safeSetJSON('retail_pos_biometric_unlock', enabled);
    if (enabled && currentUser) {
      await registerNativeBiometricCredential(currentUser).catch(() => null);
    }
    if (!canAutoSyncCloud()) {
      if (!isClientDemoMode) {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: effectiveCloudStoreId || undefined,
          description: 'Security Setting: Biometric Unlock',
          data: {
            id: 'security',
            collection: 'store_settings',
            settingId: 'security',
            payload: {
              requirePinOnStartup,
              biometricUnlockEnabled: enabled,
              masterPin,
              recoveryEmail: ownerRecoveryEmail,
              emergencyKey: emergencyRecoveryKey,
            },
          },
        });
      }
      return;
    }
    try {
      const payload: StoreSecurityConfig = {
        requirePinOnStartup,
        biometricUnlockEnabled: enabled,
        masterPin,
        recoveryEmail: ownerRecoveryEmail,
        emergencyKey: emergencyRecoveryKey,
      };
      await saveStoreSecurityToCloud(payload, effectiveCloudStoreId || undefined);
      if (primaryCloudStoreId && primaryCloudStoreId !== effectiveCloudStoreId) {
        await saveStoreSecurityToCloud(payload, primaryCloudStoreId).catch(() => {});
      }
    } catch (err) {
      console.warn('Could not sync biometric unlock setting:', err);
    }
  };

  // Automated Daily Gmail Backup Background Schedule Checker (reads refs so timer never tears down on every sale/edit)
  useEffect(() => {
    let isCancelled = false;
    let isCheckRunning = false;
    let lastAutoAttemptEpochMs = 0;

    const toLocalDateKeyFromValue = (val?: string | null): string => {
      if (!val) return '';
      const trimmed = String(val).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
      const d = new Date(trimmed);
      return Number.isNaN(d.getTime()) ? '' : getLocalDateString(d);
    };

    const persistAutoBackupTimestampToStore = (sentIso: string, emailUsed?: string) => {
      const targetCloudStoreId = storeProfileRef.current?.id || getActiveTenantStoreId();
      setStoreProfile((prev) => {
        if (!prev) return prev;
        const updated: StoreSubscriptionProfile = {
          ...prev,
          lastAutoBackupDate: sentIso,
          ...(emailUsed && !prev.backupEmail ? { backupEmail: emailUsed, backupEmailConfirmed: true } : {}),
        };
        safeSetJSON('rofani_pos_store_profile', updated);
        return updated;
      });
      if (
        targetCloudStoreId &&
        targetCloudStoreId !== '__unauthenticated__' &&
        targetCloudStoreId !== CLIENT_DEMO_STORE_ID &&
        isAuthorizedCloudUser(auth.currentUser)
      ) {
        updateStoreProfileDetails(targetCloudStoreId, {
          lastAutoBackupDate: sentIso,
        }).catch(() => {});
      }
    };

    const handleBackupEmailSent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ timestamp?: string; recipientEmail?: string }>)?.detail;
      const sentIso = detail?.timestamp || new Date().toISOString();
      persistAutoBackupTimestampToStore(sentIso, detail?.recipientEmail);
    };
    window.addEventListener(BACKUP_EMAIL_SENT_EVENT, handleBackupEmailSent);

    const performDailyBackupCheck = async () => {
      if (isCheckRunning || isCancelled || isClientDemoMode) return;
      isCheckRunning = true;
      try {
        const settings = getBackupSettings();
        const storeEmail = (storeProfileRef.current?.backupEmail || '').trim();
        const effectiveAutoEnabled =
          typeof storeProfileRef.current?.emailAutoBackupEnabled === 'boolean'
            ? storeProfileRef.current.emailAutoBackupEnabled
            : settings.enabled;
        if (!effectiveAutoEnabled) return;

        const now = new Date();
        const todayStr = getLocalDateString(now);
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        const localDismissedDate = safeGetJSON<string>(
          'rofani_pos_dismissed_backup_banner_date',
          '',
          (v) => typeof v === 'string'
        );
        const isDismissedToday =
          isBackupBannerDismissedForDate(todayStr) ||
          storeProfileRef.current?.dismissedBackupBannerDate === todayStr ||
          localDismissedDate === todayStr;

        const localSavedEmail = safeGetJSON<string>(
          'rofani_pos_backup_email',
          '',
          (v) => typeof v === 'string'
        ).trim();
        const configuredEmail =
          storeEmail ||
          localSavedEmail ||
          (settings.recipientEmail || '').trim();
        const hasConfiguredEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail);

        // Ensure configured backup email with Auto Backup ON stays confirmed/trusted automatically
        if (hasConfiguredEmail && !settings.recipientEmailConfirmed) {
          safeSetJSON('rofani_pos_backup_email', configuredEmail);
          saveBackupSettings({
            recipientEmail: configuredEmail,
            recipientEmailConfirmed: true,
          });
        }

        // Compare against both local lastSentDate and stores/{storeId}.lastAutoBackupDate
        const storeLastAutoDateKey = toLocalDateKeyFromValue(
          storeProfileRef.current?.lastAutoBackupDate
        );
        const alreadySentToday =
          settings.lastSentDate === todayStr || storeLastAutoDateKey === todayStr;
        if (alreadySentToday) return;

        const scheduledMin = Number.isFinite(settings.scheduledMinute)
          ? settings.scheduledMinute
          : 0;
        const isAtOrAfterScheduledTime =
          currentHour > settings.scheduledHour ||
          (currentHour === settings.scheduledHour && currentMinute >= scheduledMin);
        const lastKnownSentKey = settings.lastSentDate || storeLastAutoDateKey || '';
        const isMissedPreviousDay = lastKnownSentKey ? lastKnownSentKey < todayStr : false;
        const isDue = isAtOrAfterScheduledTime || isMissedPreviousDay;

        if (!isDue) return;

        // Only prompt gently if NO backup email is set yet (and user hasn't dismissed today's banner)
        if (!hasConfiguredEmail) {
          if (!isDismissedToday && storeProfileRef.current) {
            setBackupBanner((prev) =>
              prev
                ? prev
                : {
                    message: 'Set a backup email address in Backup Settings to enable daily automatic snapshots.',
                    type: 'info',
                  }
            );
          }
          return;
        }

        const targetCloudStoreId = storeProfileRef.current?.id || getActiveTenantStoreId();
        const currentStore =
          storesRef.current.find((s) => s.id === activeStoreIdRef.current)?.name ||
          storeProfileRef.current?.storeName ||
          'Rofani POS';

        const queueLocalSnapshotSilently = () => {
          if (settings.lastQueuedDate !== todayStr) {
            protectLargestBackup(
              productsRef.current,
              transactionsRef.current,
              customersRef.current,
              suppliersRef.current,
              expensesRef.current,
              allUsersRef.current
            );
          }
          saveBackupSettings({
            recipientEmail: configuredEmail,
            recipientEmailConfirmed: true,
            lastQueuedDate: todayStr,
            lastQueuedTimestamp: now.toISOString(),
            lastSentMessage: `Auto-backup snapshot queued locally for ${configuredEmail} (${todayStr})`,
          });
        };

        const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

        // If offline, queue locally without consuming auto-attempt quota
        // so coming online later can immediately dispatch today's backup via /api/backup/email.
        if (isOffline) {
          if (settings.lastQueuedDate !== todayStr) {
            queueLocalSnapshotSilently();
          }
          return;
        }

        // Prevent duplicate automatic sends/retries within the same day or rapid online-event bursts
        if (
          settings.lastAutoAttemptDate === todayStr ||
          Date.now() - lastAutoAttemptEpochMs < 5 * 60 * 1000
        ) {
          return;
        }
        lastAutoAttemptEpochMs = Date.now();

        console.log('[Daily Email Backup] Scheduled time reached, dispatching daily store backup via server...');
        const result = await buildAndDispatchStoreBackup({
          recipientEmail: configuredEmail,
          products: productsRef.current,
          transactions: transactionsRef.current,
          customers: customersRef.current,
          suppliers: suppliersRef.current,
          expenses: expensesRef.current,
          cashTransactions: cashTransactionsRef.current,
          allUsers: allUsersRef.current,
          storeName: currentStore,
          storeId: targetCloudStoreId,
        });

        if (isCancelled) return;

        if (result.success) {
          const sentIso = new Date().toISOString();
          const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          persistAutoBackupTimestampToStore(sentIso, configuredEmail);
          recordLastBackupMeta({
            timestamp: sentIso,
            method: 'gmail_api',
            fileName: `Rofani_Store_Backup_${todayStr}.json`,
            recipientEmail: configuredEmail,
            productsCount: productsRef.current.length,
            categoriesCount: 0,
            salesCount: transactionsRef.current.length,
            customersCount: customersRef.current.length,
            storeId: targetCloudStoreId,
            storeName: currentStore,
          });
          if (!isDismissedToday) {
            setBackupBanner({
              message: `Daily automated backup email sent to ${configuredEmail} at ${timeStr}.`,
              type: 'success',
            });
            window.setTimeout(() => {
              setBackupBanner((curr) => (curr?.type === 'success' ? null : curr));
            }, 6000);
          }
        } else {
          queueLocalSnapshotSilently();
        }
      } catch (err: any) {
        console.warn('[Daily Email Backup Background Notice]:', err?.message || err);
      } finally {
        isCheckRunning = false;
      }
    };

    const handleOnlineOrFocus = () => {
      performDailyBackupCheck();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        performDailyBackupCheck();
      }
    };

    performDailyBackupCheck();
    window.addEventListener('online', handleOnlineOrFocus);
    window.addEventListener('focus', handleOnlineOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isCancelled = true;
      window.removeEventListener('online', handleOnlineOrFocus);
      window.removeEventListener('focus', handleOnlineOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener(BACKUP_EMAIL_SENT_EVENT, handleBackupEmailSent);
    };
  }, [isClientDemoMode]);

  // Live stock alert counter synced with dismissed alerts & store notification preferences
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>(() =>
    readStoredDismissedAlertIds()
  );
  const [alertPrefsRevision, setAlertPrefsRevision] = useState(0);

  useEffect(() => {
    setDismissedAlertIds(readStoredDismissedAlertIds());
  }, [resolvedSettingsStoreId]);

  useEffect(() => {
    const handleStockAlertsUpdated = () => {
      setDismissedAlertIds(readStoredDismissedAlertIds());
    };
    const handleStorePrefsUpdated = () => {
      setAlertPrefsRevision((rev) => rev + 1);
    };
    window.addEventListener(STOCK_ALERTS_UPDATED_EVENT, handleStockAlertsUpdated);
    window.addEventListener(STORE_SETTINGS_UPDATED_EVENT, handleStorePrefsUpdated);
    return () => {
      window.removeEventListener(STOCK_ALERTS_UPDATED_EVENT, handleStockAlertsUpdated);
      window.removeEventListener(STORE_SETTINGS_UPDATED_EVENT, handleStorePrefsUpdated);
    };
  }, []);

  const defaultLowStockThreshold = React.useMemo(() => {
    const fromProfile = storeProfile?.notificationPreferences?.lowStockThreshold;
    if (typeof fromProfile === 'number' && Number.isFinite(fromProfile)) {
      return Math.max(0, fromProfile);
    }
    const scopedThreshold = safeGetJSON<number>(
      getScopedSettingKey('rofani_settings_low_stock_threshold', resolvedSettingsStoreId),
      5
    );
    return Number.isFinite(Number(scopedThreshold)) ? Math.max(0, Number(scopedThreshold)) : 5;
  }, [storeProfile?.notificationPreferences?.lowStockThreshold, resolvedSettingsStoreId, alertPrefsRevision]);

  const enableRestockAlerts = React.useMemo(() => {
    if (typeof storeProfile?.notificationPreferences?.enableRestockAlerts === 'boolean') {
      return storeProfile.notificationPreferences.enableRestockAlerts;
    }
    return Boolean(
      safeGetJSON<boolean>(
        getScopedSettingKey('rofani_settings_restock_alerts', resolvedSettingsStoreId),
        true
      )
    );
  }, [storeProfile?.notificationPreferences?.enableRestockAlerts, resolvedSettingsStoreId, alertPrefsRevision]);

  // Prune dismissed IDs that no longer exist or were restocked above threshold
  useEffect(() => {
    const pruned = pruneDismissedAlertIds(products, dismissedAlertIds, defaultLowStockThreshold);
    if (
      pruned.length !== dismissedAlertIds.length ||
      pruned.some((id, idx) => id !== dismissedAlertIds[idx])
    ) {
      setDismissedAlertIds(pruned);
      writeStoredDismissedAlertIds(pruned);
    }
  }, [products, dismissedAlertIds, defaultLowStockThreshold]);

  const stockAlertsSummary = React.useMemo(
    () =>
      getActiveStockAlertsSummary(products, dismissedAlertIds, {
        defaultThreshold: defaultLowStockThreshold,
        enableRestockAlerts,
      }),
    [products, dismissedAlertIds, defaultLowStockThreshold, enableRestockAlerts]
  );
  const lowStockProducts = stockAlertsSummary.activeAlerts;
  const lowStockCount = stockAlertsSummary.activeCount;

  // Header Calculations for Today's Sales and Gross Profit
  const todayLocalKey = getLocalDateString();
  const todayTransactions = transactions.filter(
    (tx) => getTransactionLocalDateKey(tx) === todayLocalKey
  );

  const todaySales = todayTransactions.reduce((sum, tx) => sum + tx.grandTotal, 0);

  let todayCOGS = 0;
  todayTransactions.forEach((tx) => {
    tx.items.forEach((item) => {
      todayCOGS += (item.product.costPrice || 0) * item.quantity;
    });
  });

  const totalGrossSales = transactions.reduce((sum, tx) => sum + tx.grandTotal, 0);
  let totalCOGS = 0;
  transactions.forEach((tx) => {
    tx.items.forEach((item) => {
      totalCOGS += (item.product.costPrice || 0) * item.quantity;
    });
  });

  const grossProfitAmount = totalGrossSales - totalCOGS;
  const profitMarginPercent = totalGrossSales > 0 ? (grossProfitAmount / totalGrossSales) * 100 : 0;

  // Handlers for state updates
  const handlePayCommission = (payout: StaffCommissionPayout) => {
    setCommissionPayouts((prev) => [payout, ...prev]);

    // Record expense for paid commission
    if (payout.paidAmount > 0) {
      const commExpense: Expense = {
        id: `exp-comm-${Date.now()}`,
        date: payout.startDate || (payout.date.length === 10 ? payout.date : new Date().toISOString().slice(0, 10)),
        category: 'Salaries',
        description: `Worker Sales Commission: ${payout.employeeName} (${payout.salesCount} sales, base: ${formatMoney(payout.totalSalesAmount, { currency: activeCurrency })})`,
        amount: payout.paidAmount,
        paymentMethod: payout.paymentMethod === 'salary_addition' ? 'bank_transfer' : ((payout.paymentMethod as any) || 'mpesa'),
        recordedBy: payout.paidBy || currentUser.name,
        receiptNo: payout.referenceNo || payout.id,
        recurringType: 'One-Time',
        status: 'Paid',
        updatedAt: new Date().toISOString(),
      };
      setExpenses((prev) => [commExpense, ...prev]);
    }

    // Automatically apply loan deduction to worker loan if applicable
    if (payout.loanDeduction && payout.deductedLoanId && payout.loanDeduction > 0) {
      const repayment: WorkerLoanRepayment = {
        id: `rep-comm-${Date.now()}`,
        loanId: payout.deductedLoanId,
        amount: payout.loanDeduction,
        date: new Date().toISOString().slice(0, 10),
        paymentMethod: 'salary_deduction',
        referenceNo: payout.referenceNo || payout.id,
        notes: `Automatic deduction from sales commission payout (${payout.id})`,
        recordedBy: `${currentUser.name} (${currentUser.role})`
      };
      handleRepayWorkerLoan(payout.deductedLoanId, repayment);
    }
  };

  const handleUpdateUserCommissionRate = (userId: string, newRate: number) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    const existingTarget = allUsersRef.current.find((u) => u.id === userId) || allUsers.find((u) => u.id === userId);
    const updatedTarget = existingTarget
      ? { ...existingTarget, commissionRate: newRate, updatedAt: nowIso }
      : null;
    const prevList = allUsersRef.current.length > 0 ? allUsersRef.current : allUsers;
    const nextList = prevList.map((u) => (u.id === userId ? { ...u, commissionRate: newRate, updatedAt: nowIso } : u));
    allUsersRef.current = nextList;
    setAllUsers(nextList);
    safeSetJSON('retail_pos_users', nextList);
    if (targetStoreId) {
      cacheTenantArrayLocally('retail_pos_users', targetStoreId, nextList, 'users');
    }
    if (updatedTarget) {
      if (canAutoSyncCloud()) {
        saveUserToCloud(updatedTarget, targetStoreId)
          .then(() => clearPendingSyncItemsForRecord('user', updatedTarget.id))
          .catch(() => {
            addPendingSyncItem({ type: 'user', description: `Staff Commission Rate: ${updatedTarget.name}`, data: updatedTarget });
          });
      } else {
        addPendingSyncItem({ type: 'user', description: `Staff Commission Rate: ${updatedTarget.name}`, data: updatedTarget });
      }
    }
  };

  const handleUpdateUserCommissionSettings = (userId: string, settings: Partial<User>) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    const existingTarget = allUsersRef.current.find((u) => u.id === userId) || allUsers.find((u) => u.id === userId);
    const updatedTarget = existingTarget
      ? { ...existingTarget, ...settings, updatedAt: nowIso }
      : null;
    const prevList = allUsersRef.current.length > 0 ? allUsersRef.current : allUsers;
    const nextList = prevList.map((u) => (u.id === userId ? { ...u, ...settings, updatedAt: nowIso } : u));
    allUsersRef.current = nextList;
    setAllUsers(nextList);
    safeSetJSON('retail_pos_users', nextList);
    if (targetStoreId) {
      cacheTenantArrayLocally('retail_pos_users', targetStoreId, nextList, 'users');
    }
    if (currentUser.id === userId) {
      const nextUser = { ...currentUser, ...settings, updatedAt: nowIso };
      currentUserRef.current = nextUser;
      setCurrentUser(nextUser);
      safeSetJSON('retail_pos_active_user', nextUser);
    }
    if (updatedTarget) {
      if (canAutoSyncCloud()) {
        saveUserToCloud(updatedTarget, targetStoreId)
          .then(() => clearPendingSyncItemsForRecord('user', updatedTarget.id))
          .catch(() => {
            addPendingSyncItem({ type: 'user', description: `Staff Commission Settings: ${updatedTarget.name}`, data: updatedTarget });
          });
      } else {
        addPendingSyncItem({ type: 'user', description: `Staff Commission Settings: ${updatedTarget.name}`, data: updatedTarget });
      }
    }
  };

  const handlePaySalary = (payout: WorkerSalaryPayout) => {
    setSalaryPayouts((prev) => [payout, ...prev]);

    // Record net paid salary under Expenses -> Salaries and sync to cloud
    if (payout.netPayPaid > 0) {
      const salaryExpense: Expense = {
        id: `exp-sal-${Date.now()}`,
        date: payout.paidAt ? payout.paidAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
        category: 'Salaries',
        description: `Salary / Wage: ${payout.employeeName} (${payout.payPeriodLabel})`,
        amount: payout.netPayPaid,
        paymentMethod: payout.paymentMethod,
        recordedBy: payout.paidBy || currentUser.name,
        receiptNo: payout.referenceNo || payout.id,
        recurringType: 'One-Time',
        status: 'Paid',
        updatedAt: new Date().toISOString(),
      };
      handleAddExpense(salaryExpense);
    }

    // Automatically apply loan/advance deduction to worker loan balance if applicable
    if (payout.loanDeduction > 0 && payout.deductedLoanId) {
      const repayment: WorkerLoanRepayment = {
        id: `rep-sal-${Date.now()}`,
        loanId: payout.deductedLoanId,
        amount: payout.loanDeduction,
        date: new Date().toISOString().slice(0, 10),
        paymentMethod: 'salary_deduction',
        referenceNo: payout.referenceNo || payout.id,
        notes: `Automatic salary deduction from payslip ${payout.id} (${payout.payPeriodLabel})`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
      };
      handleRepayWorkerLoan(payout.deductedLoanId, repayment);
    }
  };

  const handleUpdateUserSalarySettings = (userId: string, settings: Partial<User>) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = effectiveCloudStoreId || primaryCloudStoreId || undefined;
    const existingTarget = allUsersRef.current.find((u) => u.id === userId) || allUsers.find((u) => u.id === userId);
    const updatedTarget = existingTarget
      ? { ...existingTarget, ...settings, updatedAt: nowIso }
      : null;
    const prevList = allUsersRef.current.length > 0 ? allUsersRef.current : allUsers;
    const nextList = prevList.map((u) => (u.id === userId ? { ...u, ...settings, updatedAt: nowIso } : u));
    allUsersRef.current = nextList;
    setAllUsers(nextList);
    safeSetJSON('retail_pos_users', nextList);
    if (targetStoreId) {
      cacheTenantArrayLocally('retail_pos_users', targetStoreId, nextList, 'users');
    }
    if (currentUser.id === userId) {
      const nextUser = { ...currentUser, ...settings, updatedAt: nowIso };
      currentUserRef.current = nextUser;
      setCurrentUser(nextUser);
      safeSetJSON('retail_pos_active_user', nextUser);
    }
    if (updatedTarget) {
      if (canAutoSyncCloud()) {
        saveUserToCloud(updatedTarget, targetStoreId)
          .then(() => clearPendingSyncItemsForRecord('user', updatedTarget.id))
          .catch(() => {
            addPendingSyncItem({ type: 'user', description: `Staff Salary Settings: ${updatedTarget.name}`, data: updatedTarget });
          });
      } else {
        addPendingSyncItem({ type: 'user', description: `Staff Salary Settings: ${updatedTarget.name}`, data: updatedTarget });
      }
    }
  };

  const handleReattributeSale = (txId: string, salesRepId: string, salesRepName: string) => {
    const nowIso = new Date().toISOString();
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, salesRepId, salesRepName, editedAt: nowIso, updatedAt: nowIso } : tx))
    );
  };

  const resolveActiveStoreMeta = () => {
    const activeTenant = getActiveTenantStoreId();
    const activePinSession = getStaffPinSession();
    const sid =
      staffPinSession?.storeId ||
      activePinSession?.storeId ||
      staffInviteLockStoreId ||
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid : undefined) ||
      (activeTenant &&
      activeTenant !== UNAUTHENTICATED_SCOPE_ID &&
      activeTenant !== OWNER_PRIMARY_STORE_ID &&
      activeTenant !== 'default' &&
      !isClientDemoScope(activeTenant)
        ? activeTenant
        : undefined);
    const workerId = staffPinSession?.workerId || activePinSession?.workerId || currentUser?.id || undefined;
    const workerName = staffPinSession?.workerName || activePinSession?.workerName || currentUser?.name || undefined;
    return { storeId: sid || undefined, workerId, workerName };
  };

  const handleCompleteSale = (
    tx: Transaction,
    updatedProducts: Product[],
    updatedCustomers: Customer[]
  ) => {
    const nowIso = new Date().toISOString();
    const meta = resolveActiveStoreMeta();
    const activePinSession = getStaffPinSession() || staffPinSession;
    const seller = resolveActiveCheckoutSeller({
      tx,
      currentUser,
      staffPinSession: activePinSession,
      firebaseDisplayName: firebaseUser?.displayName || null,
      firebaseEmail: firebaseUser?.email || null,
      isOwnerAccount,
    });
    const stampedSaleDate =
      tx.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.saleDate.trim())
        ? tx.saleDate.trim()
        : getLocalDateString(tx.date ? new Date(tx.date) : new Date());
    const stampedTx: Transaction = {
      ...tx,
      storeId: tx.storeId || meta.storeId,
      saleDate: stampedSaleDate,
      staffId: seller.staffId,
      staffName: seller.staffName,
      staffRole: seller.staffRole,
      workerId: seller.staffId || tx.workerId || tx.cashierId || tx.salesRepId || meta.workerId,
      workerName: seller.staffName,
      cashierName: seller.staffName,
      salesRepName: tx.salesRepName && tx.salesRepName !== 'Store Account' ? tx.salesRepName : seller.staffName,
      soldBy: seller.staffName,
      updatedAt: tx.updatedAt || nowIso,
    };
    setTransactions((prev) => {
      const updated = [stampedTx, ...prev.filter((t) => t.id !== stampedTx.id)];
      safeSetJSON('retail_pos_transactions', updated);
      safeSetJSON('pos_store_sales', updated);
      try {
        const persistSid = stampedTx.storeId || meta.storeId || getActiveTenantStoreId();
        saveToIDB(resolveTenantStorageKey('retail_pos_transactions', persistSid), updated).catch(() => {});
        saveToIDB(resolveTenantStorageKey('pos_store_sales', persistSid), updated).catch(() => {});
      } catch {}
      return updated;
    });
    if (shopControls.alertOnAnySale) {
      pushActivityAlert(
        'info',
        'Sale Recorded',
        `${stampedTx.staffName || stampedTx.soldBy || stampedTx.salesRepName || stampedTx.cashierName || currentUser.name} completed ${stampedTx.receiptNumber} for ${formatMoney(stampedTx.grandTotal || 0, { currency: activeCurrency })}.`
      );
    }
    const soldProductIds = new Set((stampedTx.items || []).map((it) => it.product?.id || (it as any).productId));

    // Detect any sold product reaching or dropping below its minimum stock limit during this sale
    const previousStockById = new Map<string, number>(
      products.map((p) => [p.id, p.stockQuantity])
    );
    const triggeredLowStockItems: LowStockPushAlertItem[] = [];
    updatedProducts.forEach((p) => {
      if (!soldProductIds.has(p.id)) return;
      const minLimit = typeof p.minStockAlert === 'number' ? p.minStockAlert : 5;
      const prevStock = previousStockById.get(p.id) ?? p.stockQuantity;
      const remainingStock = p.stockQuantity;
      if (remainingStock < prevStock && remainingStock <= minLimit) {
        triggeredLowStockItems.push({
          productId: p.id,
          name: p.name,
          sku: p.sku || '',
          unit: p.unit || 'pcs',
          previousStock: prevStock,
          remainingStock,
          minStockLimit: minLimit,
          severity: remainingStock <= 0 ? 'out_of_stock' : 'low_stock',
        });
      }
    });

    if (triggeredLowStockItems.length > 0) {
      const hasOutOfStock = triggeredLowStockItems.some((item) => item.severity === 'out_of_stock');
      playLowStockAlertSound(hasOutOfStock);
      const newAlert: LowStockPushAlert = {
        id: `low-stock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        receiptNumber: stampedTx.receiptNumber || stampedTx.id,
        triggeredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        items: triggeredLowStockItems,
      };
      setLowStockPushAlerts((prev) => [newAlert, ...prev].slice(0, 3));
    }

    const stampedUpdatedProducts = updatedProducts.map((p) =>
      soldProductIds.has(p.id)
        ? {
            ...p,
            storeId: p.storeId || meta.storeId,
            workerId: meta.workerId || p.workerId,
            workerName: meta.workerName || p.workerName,
            updatedAt: nowIso,
          }
        : p
    );
    const stampedUpdatedCustomers = updatedCustomers.map((c) =>
      c.id === stampedTx.customerId
        ? {
            ...c,
            storeId: c.storeId || meta.storeId,
            workerId: meta.workerId || c.workerId,
            workerName: meta.workerName || c.workerName,
            updatedAt: nowIso,
          }
        : c
    );
    setProducts(stampedUpdatedProducts);
    setCustomers(stampedUpdatedCustomers);

    const affectedProducts = stampedUpdatedProducts.filter((p) => soldProductIds.has(p.id));
    const productsToSync = affectedProducts;

    // 1) ALWAYS persist the completed sale to the IndexedDB offline queue FIRST
    //    using a deterministic queue ID (`sync:{storeId}:sale:{tx.id}`) so crashes,
    //    reloads, or network drops can never lose a completed receipt.
    const queuedSale = addPendingSyncItem(
      {
        type: 'sale',
        storeId: meta.storeId,
        description: `POS Sale #${stampedTx.receiptNumber} (${formatMoney(stampedTx.grandTotal, { currency: activeCurrency })})`,
        data: stampedTx,
      },
      { skipAutoSync: true }
    );

    const canImmediateSaleWrite =
      !isClientDemoMode &&
      !getIsQuotaExceeded() &&
      getIsOnline() &&
      (typeof navigator === 'undefined' || navigator.onLine) &&
      (isAuthorizedCloudUser(auth.currentUser) ||
        Boolean(getStaffPinSession()?.storeId && auth.currentUser));

    if (!canImmediateSaleWrite) {
      if (getIsQuotaExceeded()) {
        setLastSyncError('sale_write: Cloud Firestore daily quota reached. Sale queued safely offline.');
      } else if (!getIsOnline() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        setLastSyncError('sale_write: Device offline. Sale queued safely for upload.');
      } else {
        setLastSyncError('sale_write: Cloud session not signed in. Sale queued safely on this device.');
      }
    } else {
      // 2) Immediately upsert to canonical Firestore path stores/{storeId}/transactions/{tx.id}
      //    (deterministic doc ID prevents duplicates) + targeted stock updates for sold items only.
      const customerToUpdate = stampedUpdatedCustomers.find((c) => c.id === stampedTx.customerId);
      commitSaleToCloudBatch(stampedTx, productsToSync, customerToUpdate, meta.storeId)
        .then(() => {
          removePendingSyncItem(queuedSale.id);
          clearSyncItemFailures([queuedSale.id]);
          setLastSyncedTime(new Date().toLocaleTimeString());
          setCloudSyncStatus('synced');
          setLastSyncError((prev) => (prev && prev.startsWith('sale_write:') ? null : prev));
          addSyncHistoryEntry({
            operation: 'realtime_sale',
            status: 'success',
            syncedCount: 1,
            failedCount: 0,
            summary: `Live synced Sale #${stampedTx.receiptNumber} (${formatMoney(stampedTx.grandTotal, { currency: activeCurrency })})`,
          });
        })
        .catch((err) => {
          const errCode = String((err as any)?.code || '').trim();
          const errMsg = err instanceof Error ? err.message : String(err);
          const displayErr = errCode && !errMsg.includes(errCode) ? `${errCode}: ${errMsg}` : errMsg;
          setLastSyncError(`sale_write: ${displayErr.slice(0, 180)}`);
          if (isQuotaExceededError(err)) {
            markQuotaExceeded();
            recordAutoSyncFailure('quota', 'Cloud Firestore daily free quota reached.');
            setIsCloudQuotaExceeded(true);
            setCloudSyncStatus('quota_exceeded');
          } else {
            setCloudSyncStatus('error');
            console.warn('[Sale Cloud Sync Notice] Sale kept in offline queue after cloud write failure:', err);
          }
          // Surface the actual Firestore write error in the UI instead of swallowing it.
          const isPermWriteErr = /permission-denied|insufficient|missing or insufficient/i.test(
            `${errCode} ${errMsg}`
          );
          pushActivityAlert(
            isPermWriteErr ? 'danger' : 'warning',
            isPermWriteErr
              ? 'Firestore Permission Error — Sale Kept Offline'
              : 'Sale Saved Locally — Cloud Upload Failed',
            `Sale #${stampedTx.receiptNumber} (${`stores/${meta.storeId || 'unknown'}/sales/${stampedTx.id}`}) is safe in the offline queue, but upload failed: ${displayErr.slice(0, 140)}`
          );
          addSyncHistoryEntry({
            operation: 'realtime_sale',
            status: 'failed',
            syncedCount: 0,
            failedCount: 1,
            summary: `Sale #${stampedTx.receiptNumber} kept in offline queue after cloud write failure`,
            errorDetails: displayErr,
          });
          // Keep the sale queued in IndexedDB (never cleared). Do NOT mark permanently skipped
          // so the next manual "Sync Range" / "Sync Now" immediately retries uploading it.
        });
    }

    // Record deposit wallet deduction entry if customer used advance deposit at POS checkout
    if ((stampedTx.depositAppliedAmount || 0) > 0) {
      const custSnapshot = stampedUpdatedCustomers.find((c) => c.id === stampedTx.customerId);
      const depositUsedRecord: CustomerDepositRecord = {
        id: `dep-app-${Date.now()}`,
        receiptRef: `USE-${stampedTx.receiptNumber}`,
        type: 'deposit_applied',
        customerId: stampedTx.customerId || 'cust-1',
        customerName: stampedTx.customerName || 'Customer',
        customerPhone: stampedTx.customerPhone,
        amount: stampedTx.depositAppliedAmount || 0,
        paymentMethod: 'store_credit',
        referenceNo: stampedTx.receiptNumber,
        linkedTransactionId: stampedTx.id,
        linkedReceiptNumber: stampedTx.receiptNumber,
        balanceAfterDebt: custSnapshot?.currentBalanceDue ?? 0,
        depositBalanceAfter: custSnapshot?.depositBalance ?? 0,
        notes: `Applied from Advance Deposit Wallet at POS checkout`,
        recordedBy: stampedTx.cashierName || currentUser.name,
        date: nowIso,
        updatedAt: nowIso,
      };
      setCustomerDeposits((prev) => [depositUsedRecord, ...prev]);
      if (!canAutoSyncCloud()) {
        addPendingSyncItem({
          type: 'customer_deposit',
          storeId: meta.storeId,
          description: `Deposit Applied: ${depositUsedRecord.customerName}`,
          data: depositUsedRecord,
        });
      } else {
        saveCustomerDepositToCloud(depositUsedRecord, meta.storeId).catch(() => {
          addPendingSyncItem({
            type: 'customer_deposit',
            storeId: meta.storeId,
            description: `Deposit Applied: ${depositUsedRecord.customerName}`,
            data: depositUsedRecord,
          });
        });
      }
    }
  };

  const handleAddCustomer = (newCust: Customer) => {
    if (findDuplicateCustomer(newCust, customers)) {
      return;
    }
    const nowIso = new Date().toISOString();
    const meta = resolveActiveStoreMeta();
    const stampedCust: Customer = {
      ...newCust,
      storeId: newCust.storeId || meta.storeId,
      workerId: newCust.workerId || meta.workerId,
      workerName: newCust.workerName || meta.workerName,
      createdAt: newCust.createdAt || nowIso,
      updatedAt: newCust.updatedAt || nowIso,
    };
    setCustomers((prev) => {
      if (findDuplicateCustomer(stampedCust, prev)) return prev;
      return [...prev, stampedCust];
    });
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'customer',
        storeId: meta.storeId,
        description: `Add Customer: ${stampedCust.name} (${stampedCust.phone})`,
        data: stampedCust,
      });
    } else {
      saveCustomerToCloud(stampedCust, meta.storeId).catch(() => {
        addPendingSyncItem({
          type: 'customer',
          storeId: meta.storeId,
          description: `Add Customer: ${stampedCust.name} (${stampedCust.phone})`,
          data: stampedCust,
        });
      });
    }
  };

  const handleSaveCustomer = (cust: Customer) => {
    const existingCust = customers.find((c) => c.id === cust.id);
    if (!existingCust && findDuplicateCustomer(cust, customers, cust.id)) {
      return;
    }
    const nowIso = new Date().toISOString();
    const meta = resolveActiveStoreMeta();
    const stampedCust: Customer = {
      ...cust,
      storeId: cust.storeId || meta.storeId,
      workerId: meta.workerId || cust.workerId,
      workerName: meta.workerName || cust.workerName,
      createdAt: cust.createdAt || nowIso,
      updatedAt: nowIso,
    };
    setCustomers((prev) => {
      const idx = prev.findIndex((c) => c.id === stampedCust.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = stampedCust;
        return copy;
      }
      if (findDuplicateCustomer(stampedCust, prev, stampedCust.id)) return prev;
      return [stampedCust, ...prev];
    });
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'customer',
        storeId: meta.storeId,
        description: `Update Customer: ${stampedCust.name} (${stampedCust.phone})`,
        data: stampedCust,
      });
    } else {
      saveCustomerToCloud(stampedCust, meta.storeId).catch(() => {
        addPendingSyncItem({
          type: 'customer',
          storeId: meta.storeId,
          description: `Update Customer: ${stampedCust.name} (${stampedCust.phone})`,
          data: stampedCust,
        });
      });
    }
  };

  const handleDeleteCustomer = (customerId: string) => {
    setCustomers((prev) => {
      const updated = prev.filter((c) => c.id !== customerId);
      saveToIDB(resolveTenantStorageKey('retail_pos_customers'), updated).catch(() => {});
      if (updated.length === 0) {
        try {
          localStorage.removeItem(resolveTenantStorageKey('retail_pos_customers'));
        } catch {}
      }
      return updated;
    });
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'customer',
        description: `Delete Customer (${customerId})`,
        data: { id: customerId, _deleted: true },
      });
    } else {
      deleteCustomerFromCloud(customerId).catch(() => {
        addPendingSyncItem({
          type: 'customer',
          description: `Delete Customer (${customerId})`,
          data: { id: customerId, _deleted: true },
        });
      });
    }
  };

  const handleSaveSupplier = (sup: Supplier) => {
    const existingSup = suppliers.find((s) => s.id === sup.id);
    if (!existingSup && findDuplicateSupplier(sup, suppliers, sup.id)) {
      return;
    }
    const nowIso = new Date().toISOString();
    const stampedSup: Supplier = {
      ...sup,
      createdAt: sup.createdAt || nowIso,
      updatedAt: nowIso,
    };
    const deletedIds: string[] = safeGetJSON('retail_pos_deleted_suppliers', []);
    if (deletedIds.includes(stampedSup.id)) {
      safeSetJSON(
        'retail_pos_deleted_suppliers',
        deletedIds.filter((id) => id !== stampedSup.id)
      );
    }

    setSuppliers((prev) => {
      const idx = prev.findIndex((s) => s.id === stampedSup.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = stampedSup;
        return copy;
      }
      if (findDuplicateSupplier(stampedSup, prev, stampedSup.id)) return prev;
      return [...prev, stampedSup];
    });
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'supplier',
        description: `Supplier: ${stampedSup.name}`,
        data: stampedSup,
      });
    } else {
      saveSupplierToCloud(stampedSup).catch(() => {
        addPendingSyncItem({
          type: 'supplier',
          description: `Supplier: ${stampedSup.name}`,
          data: stampedSup,
        });
      });
    }
  };

  const handleDeleteSupplier = (supplierId: string, cascadeProducts: boolean = true) => {
    const targetSupplier = suppliers.find((s) => s.id === supplierId);
    const targetName = targetSupplier?.name?.trim().toLowerCase();

    // Prevent resurrection on cloud pulls
    const deletedIds: string[] = safeGetJSON('retail_pos_deleted_suppliers', []);
    if (!deletedIds.includes(supplierId)) {
      safeSetJSON('retail_pos_deleted_suppliers', [...deletedIds, supplierId]);
    }

    setSuppliers((prev) => {
      const updated = prev.filter((s) => s.id !== supplierId);
      if (updated.length > 0) {
        safeSetJSON('retail_pos_suppliers', updated);
      } else {
        try {
          localStorage.removeItem(resolveTenantStorageKey('retail_pos_suppliers'));
        } catch {}
      }
      saveToIDB(resolveTenantStorageKey('retail_pos_suppliers'), updated).catch(() => {});
      return updated;
    });

    if (targetName && cascadeProducts) {
      const affected: Product[] = [];
      setProducts((prev) => {
        const updated = prev.map((p) => {
          if (p.supplierName && p.supplierName.trim().toLowerCase() === targetName) {
            const nextProd = { ...p, supplierName: 'Direct Wholesale', updatedAt: new Date().toISOString() };
            affected.push(nextProd);
            return nextProd;
          }
          return p;
        });
        safeSetJSON('retail_pos_products', updated);
        return updated;
      });
      if (affected.length > 0 && canAutoSyncCloud()) {
        batchSaveProductsToCloud(affected).catch(() => {});
      }
    }

    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'supplier',
        description: `Delete Supplier (${supplierId})`,
        data: { id: supplierId, _deleted: true },
      });
    } else {
      deleteSupplierFromCloud(supplierId).catch(() => {
        addPendingSyncItem({
          type: 'supplier',
          description: `Delete Supplier (${supplierId})`,
          data: { id: supplierId, _deleted: true },
        });
      });
    }
  };

  const handleRecordCustomerDebtPayment = (
    customerId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string
  ) => {
    let customerName = 'Customer';
    const nowIso = new Date().toISOString();
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === customerId) {
          customerName = c.name;
          const newBalance = Math.max(0, (c.currentBalanceDue || 0) - amount);
          return {
            ...c,
            currentBalanceDue: newBalance,
            updatedAt: nowIso,
          };
        }
        return c;
      })
    );

    const cashEntry: CashTransaction = {
      id: `cash-in-${Date.now()}`,
      type: 'CASH_IN',
      category: 'Customer Debt Payment',
      amount,
      date: new Date().toISOString(),
      sourceDestination: customerName,
      referenceNo: reference || `DEBT-REC-${Date.now().toString().slice(-6)}`,
      paymentMethod:
        paymentMethod === 'cheque'
          ? 'cheque'
          : paymentMethod === 'mpesa'
          ? 'mpesa'
          : paymentMethod === 'Bank' || paymentMethod === 'bank_transfer'
          ? 'bank_transfer'
          : 'cash',
      description: `Debt repayment from ${customerName}${notes ? ` - ${notes}` : ''}`,
      recordedBy: `${currentUser.name} (${currentUser.role})`,
      status: 'Completed',
      notes: notes || undefined,
    };
    handleAddCashTransaction(cashEntry);
  };

  const handleRecordCustomerDepositOrPayment = (params: {
    customerId: string;
    mode: 'deposit' | 'partial_payment';
    amount: number;
    paymentMethod: PaymentMethod | 'store_credit';
    linkedTransactionId?: string;
    referenceNo?: string;
    notes?: string;
  }) => {
    const {
      customerId,
      mode,
      amount,
      paymentMethod,
      linkedTransactionId,
      referenceNo,
      notes,
    } = params;
    const cleanAmount = Math.max(0, Number(amount) || 0);
    if (cleanAmount <= 0) return;

    const nowIso = new Date().toISOString();
    const targetCustomer = customersRef.current.find((c) => c.id === customerId);
    if (!targetCustomer) return;

    const currentDebt = Math.max(0, Number(targetCustomer.currentBalanceDue) || 0);
    const currentDeposit = Math.max(0, Number(targetCustomer.depositBalance) || 0);

    let nextDebt = currentDebt;
    let nextDeposit = currentDeposit;

    if (mode === 'deposit') {
      nextDeposit = currentDeposit + cleanAmount;
    } else {
      nextDebt = Math.max(0, currentDebt - cleanAmount);
      if (paymentMethod === 'store_credit') {
        nextDeposit = Math.max(0, currentDeposit - cleanAmount);
      }
    }

    const updatedCustomer: Customer = {
      ...targetCustomer,
      currentBalanceDue: nextDebt,
      depositBalance: nextDeposit,
      updatedAt: nowIso,
    };

    setCustomers((prev) => prev.map((c) => (c.id === customerId ? updatedCustomer : c)));

    // Settle linked invoice or FIFO across open invoices if partial_payment
    let linkedReceiptNumber: string | undefined;
    const updatedTransactions: Transaction[] = [];
    if (mode === 'partial_payment') {
      let remainingToAllocate = cleanAmount;
      setTransactions((prev) => {
        const nextList = prev.map((tx) => {
          if (tx.customerId !== customerId) return tx;
          const txBal = Math.max(0, Number(tx.balanceDue) || 0);
          if (txBal <= 0) return tx;
          if (linkedTransactionId && tx.id !== linkedTransactionId) return tx;
          if (remainingToAllocate <= 0) return tx;

          const applied = Math.min(txBal, remainingToAllocate);
          remainingToAllocate -= applied;
          if (!linkedReceiptNumber) linkedReceiptNumber = tx.receiptNumber;

          const newAmountPaid = (Number(tx.amountPaid) || 0) + applied;
          const newBalanceDue = Math.max(0, txBal - applied);
          const updatedTx: Transaction = {
            ...tx,
            amountPaid: newAmountPaid,
            balanceDue: newBalanceDue,
            paymentStatus: newBalanceDue <= 0 ? 'Paid' : 'Partial',
            updatedAt: nowIso,
          };
          updatedTransactions.push(updatedTx);
          return updatedTx;
        });
        return nextList;
      });
    }

    const prefix = mode === 'deposit' ? 'DEP' : 'PAY';
    const receiptRef = `${prefix}-${nowIso.slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-4)}`;

    const record: CustomerDepositRecord = {
      id: `cust-dep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptRef,
      type: mode,
      customerId,
      customerName: targetCustomer.name,
      customerPhone: targetCustomer.phone,
      amount: cleanAmount,
      paymentMethod,
      referenceNo: referenceNo?.trim() || receiptRef,
      linkedTransactionId,
      linkedReceiptNumber,
      balanceAfterDebt: nextDebt,
      depositBalanceAfter: nextDeposit,
      notes: notes?.trim() || undefined,
      recordedBy: `${currentUser.name} (${currentUser.role})`,
      date: nowIso,
      updatedAt: nowIso,
    };

    setCustomerDeposits((prev) => [record, ...prev]);

    // Log into Cash Management unless paid strictly from existing Deposit Wallet (store_credit)
    if (paymentMethod !== 'store_credit') {
      const cashEntry: CashTransaction = {
        id: `cash-in-${Date.now()}`,
        type: 'CASH_IN',
        category: mode === 'deposit' ? 'Customer Deposit' : 'Customer Debt Payment',
        amount: cleanAmount,
        date: nowIso,
        sourceDestination: targetCustomer.name,
        referenceNo: record.referenceNo,
        paymentMethod:
          paymentMethod === 'cheque'
            ? 'cheque'
            : paymentMethod === 'mpesa'
            ? 'mpesa'
            : paymentMethod === 'credit_card' || paymentMethod === 'upi' || paymentMethod === 'Bank' || paymentMethod === 'bank_transfer'
            ? 'bank_transfer'
            : 'cash',
        description:
          mode === 'deposit'
            ? `Advance deposit from ${targetCustomer.name}${notes ? ` - ${notes}` : ''}`
            : `Invoice partial/debt payment from ${targetCustomer.name}${linkedReceiptNumber ? ` (${linkedReceiptNumber})` : ''}`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        status: 'Completed',
        notes: notes?.trim() || undefined,
      };
      handleAddCashTransaction(cashEntry);
    }

    // Cloud sync or queue
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({ type: 'customer', description: `Customer Wallet: ${updatedCustomer.name}`, data: updatedCustomer });
      addPendingSyncItem({ type: 'customer_deposit', description: `${mode}: ${updatedCustomer.name}`, data: record });
      updatedTransactions.forEach((tx) =>
        addPendingSyncItem({ type: 'sale', description: `Invoice Balance Update: ${tx.receiptNumber}`, data: tx })
      );
    } else {
      saveCustomerToCloud(updatedCustomer).catch(() =>
        addPendingSyncItem({ type: 'customer', description: `Customer Wallet: ${updatedCustomer.name}`, data: updatedCustomer })
      );
      saveCustomerDepositToCloud(record).catch(() =>
        addPendingSyncItem({ type: 'customer_deposit', description: `${mode}: ${updatedCustomer.name}`, data: record })
      );
      updatedTransactions.forEach((tx) =>
        saveTransactionToCloud(tx).catch(() =>
          addPendingSyncItem({ type: 'sale', description: `Invoice Balance Update: ${tx.receiptNumber}`, data: tx })
        )
      );
    }
  };

  const handleProcessCustomerReturn = (params: {
    customer: Customer;
    transaction: Transaction;
    items: CustomerReturnItem[];
    refundMode: ReturnRefundMode;
    cashRefundAmount: number;
    cashRefundChannel?: 'cash' | 'mpesa';
    cashRefundRef?: string;
    reason: string;
    notes?: string;
  }): CustomerReturnRecord => {
    const {
      customer,
      transaction,
      items,
      refundMode,
      cashRefundAmount,
      cashRefundChannel,
      cashRefundRef,
      reason,
      notes,
    } = params;

    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.slice(0, 10).replace(/-/g, '');
    const suffix = Date.now().toString().slice(-4);
    const returnNumber = `RET-${dateStamp}-${suffix}`;
    const creditNoteNumber = `CN-${dateStamp}-${suffix}`;

    const totalRefundAmount = items.reduce((s, it) => s + (Number(it.refundSubtotal) || 0), 0);
    const restockedTotalUnits = items.reduce((s, it) => s + (it.addedBackToStock ? it.quantityReturned : 0), 0);
    const damagedTotalUnits = items.reduce((s, it) => s + (!it.addedBackToStock ? it.quantityReturned : 0), 0);

    let cleanCashRefund = Math.max(0, Number(cashRefundAmount) || 0);
    let creditIssuedAmount = 0;
    let debtReducedAmount = 0;

    if (refundMode === 'cash' || refundMode === 'mpesa') {
      cleanCashRefund = totalRefundAmount;
    } else if (refundMode === 'store_deposit') {
      cleanCashRefund = 0;
      creditIssuedAmount = totalRefundAmount;
    } else if (refundMode === 'debt_offset') {
      cleanCashRefund = 0;
      debtReducedAmount = Math.min(Math.max(0, customer.currentBalanceDue || 0), totalRefundAmount);
      creditIssuedAmount = Math.max(0, totalRefundAmount - debtReducedAmount);
    } else if (refundMode === 'partial_cash_and_credit') {
      cleanCashRefund = Math.min(totalRefundAmount, cleanCashRefund);
      creditIssuedAmount = Math.max(0, totalRefundAmount - cleanCashRefund);
    }

    // 1. Restore active inventory ONLY for items marked 'resellable' (addedBackToStock === true)
    const restockMap = new Map<string, number>();
    items.forEach((it) => {
      if (it.addedBackToStock && it.quantityReturned > 0) {
        restockMap.set(it.productId, (restockMap.get(it.productId) || 0) + it.quantityReturned);
      }
    });

    const enrichedItems: CustomerReturnItem[] = items.map((it) => {
      const prod = productsRef.current.find((p) => p.id === it.productId);
      const before = prod ? prod.stockQuantity : it.stockBeforeReturn ?? 0;
      const added = it.addedBackToStock ? it.quantityReturned : 0;
      return {
        ...it,
        stockBeforeReturn: before,
        stockAfterReturn: before + added,
      };
    });

    const updatedProductsToSync: Product[] = [];
    if (restockMap.size > 0) {
      const activeBranchKey = effectiveCloudStoreId || activeStoreId;
      setProducts((prev) =>
        prev.map((prod) => {
          const addQty = restockMap.get(prod.id);
          if (!addQty) return prod;
          const nextQty = (Number(prod.stockQuantity) || 0) + addQty;
          const updatedStoreStock =
            prod.storeStock && activeBranchKey
              ? { ...prod.storeStock, [activeBranchKey]: (prod.storeStock[activeBranchKey] || 0) + addQty }
              : prod.storeStock;
          const nextProd: Product = {
            ...prod,
            stockQuantity: nextQty,
            stock: typeof prod.stock === 'number' ? prod.stock + addQty : nextQty,
            storeStock: updatedStoreStock,
            updatedAt: nowIso,
          };
          updatedProductsToSync.push(nextProd);
          return nextProd;
        })
      );
    }

    // 2. Update Original Transaction return reconciliation
    const prevReturned = Number(transaction.returnedAmount) || 0;
    const newReturnedTotal = Math.min(transaction.grandTotal, prevReturned + totalRefundAmount);
    const updatedOriginalTx: Transaction = {
      ...transaction,
      returnedAmount: newReturnedTotal,
      returnStatus: newReturnedTotal >= transaction.grandTotal - 0.01 ? 'Full Return' : 'Partial Return',
      creditNoteRef: creditNoteNumber,
      balanceDue: Math.max(0, (Number(transaction.balanceDue) || 0) - debtReducedAmount),
      updatedAt: nowIso,
    };
    setTransactions((prev) =>
      prev.map((t) => (t.id === transaction.id ? updatedOriginalTx : t))
    );

    // 3. Update Customer Balance Due & Deposit Wallet
    const latestCust = customersRef.current.find((c) => c.id === customer.id) || customer;
    const updatedCustomer: Customer = {
      ...latestCust,
      currentBalanceDue: Math.max(0, (latestCust.currentBalanceDue || 0) - debtReducedAmount),
      depositBalance: (latestCust.depositBalance || 0) + creditIssuedAmount,
      updatedAt: nowIso,
    };
    setCustomers((prev) => prev.map((c) => (c.id === customer.id ? updatedCustomer : c)));

    // 4. Create Return & Credit Note Record
    const isEtims = Boolean(transaction.isEtimsRequested || transaction.cuin);
    const returnRecord: CustomerReturnRecord = {
      id: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      returnNumber,
      creditNoteNumber,
      originalTransactionId: transaction.id,
      originalReceiptNumber: transaction.receiptNumber,
      originalCuin: transaction.cuin,
      isEtimsCreditNote: isEtims,
      creditNoteCuin: isEtims ? `CN-CUIN-2026-${Math.floor(100000 + Math.random() * 900000)}` : undefined,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      customerKraPin: customer.kraPin || transaction.customerKraPin,
      items: enrichedItems,
      totalRefundAmount,
      refundMode,
      cashRefundAmount: cleanCashRefund,
      cashRefundChannel: cleanCashRefund > 0 ? (cashRefundChannel || (refundMode === 'mpesa' ? 'mpesa' : 'cash')) : undefined,
      cashRefundRef: cashRefundRef?.trim() || undefined,
      creditIssuedAmount,
      debtReducedAmount,
      restockedTotalUnits,
      damagedTotalUnits,
      reason: reason.trim(),
      notes: notes?.trim() || undefined,
      processedBy: `${currentUser.name} (${currentUser.role})`,
      date: nowIso,
      updatedAt: nowIso,
    };
    setCustomerReturns((prev) => [returnRecord, ...prev]);

    // 5. Log store deposit wallet credit entry if refund went into Deposit Wallet
    let refundDepositRecord: CustomerDepositRecord | null = null;
    if (creditIssuedAmount > 0) {
      refundDepositRecord = {
        id: `dep-ret-${Date.now()}`,
        receiptRef: creditNoteNumber,
        type: 'refund_credit',
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        amount: creditIssuedAmount,
        paymentMethod: 'store_credit',
        referenceNo: returnNumber,
        linkedTransactionId: transaction.id,
        linkedReceiptNumber: transaction.receiptNumber,
        balanceAfterDebt: updatedCustomer.currentBalanceDue,
        depositBalanceAfter: updatedCustomer.depositBalance,
        notes: `Store credit issued from ${returnNumber} (${reason})`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        date: nowIso,
        updatedAt: nowIso,
      };
      setCustomerDeposits((prev) => [refundDepositRecord!, ...prev]);
    }

    // 6. Log CASH_OUT entry if cash or M-Pesa was paid back to customer
    if (cleanCashRefund > 0) {
      const cashOutEntry: CashTransaction = {
        id: `cash-out-${Date.now()}`,
        type: 'CASH_OUT',
        category: 'Customer Return Refund',
        amount: cleanCashRefund,
        date: nowIso,
        sourceDestination: customer.name,
        referenceNo: cashRefundRef?.trim() || returnNumber,
        paymentMethod: (cashRefundChannel || refundMode) === 'mpesa' ? 'mpesa' : 'cash',
        description: `Customer goods return refund (${returnNumber} / ${creditNoteNumber}) for receipt ${transaction.receiptNumber}`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        status: 'Completed',
        notes: `${restockedTotalUnits} unit(s) restored to stock, ${damagedTotalUnits} unit(s) marked damaged.`,
      };
      handleAddCashTransaction(cashOutEntry);
    }

    // 7. Immutable Sensitive Audit Log for Stock Restoration / Write-Off
    const auditLog = buildSensitiveActionLog({
      actionType: 'CUSTOMER_RETURN',
      actionTitle: `Customer Return ${returnNumber} (${creditNoteNumber})`,
      user: currentUser,
      authorizingRole: currentUser.role,
      targetId: returnRecord.id,
      targetName: `${customer.name} — ${transaction.receiptNumber}`,
      details: {
        summary: `Refunded ${formatMoney(totalRefundAmount, { currency: activeCurrency })} (${refundMode}). Stock added back: +${restockedTotalUnits} unit(s); Damaged/Quarantined: ${damagedTotalUnits} unit(s).`,
        metadata: {
          returnNumber,
          creditNoteNumber,
          restockedTotalUnits,
          damagedTotalUnits,
          items: enrichedItems.map((i) => ({
            productName: i.productName,
            qtyReturned: i.quantityReturned,
            condition: i.restockCondition,
            stockBefore: i.stockBeforeReturn,
            stockAfter: i.stockAfterReturn,
          })),
        },
      },
      reason,
      severity: 'high',
    });
    handleRecordAuditLog(auditLog);

    // 8. Sync to Cloud or Pending Queue
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({ type: 'customer_return', description: `Return ${returnNumber}`, data: returnRecord });
      addPendingSyncItem({ type: 'sale', description: `Return Update: ${updatedOriginalTx.receiptNumber}`, data: updatedOriginalTx });
      addPendingSyncItem({ type: 'customer', description: `Customer Return: ${updatedCustomer.name}`, data: updatedCustomer });
      if (refundDepositRecord) {
        addPendingSyncItem({ type: 'customer_deposit', description: `Refund Credit: ${customer.name}`, data: refundDepositRecord });
      }
      updatedProductsToSync.forEach((p) =>
        addPendingSyncItem({ type: 'product', description: `Return Restock: ${p.name} (+stock)`, data: p })
      );
    } else {
      saveCustomerReturnToCloud(returnRecord).catch(() =>
        addPendingSyncItem({ type: 'customer_return', description: `Return ${returnNumber}`, data: returnRecord })
      );
      saveTransactionToCloud(updatedOriginalTx).catch(() =>
        addPendingSyncItem({ type: 'sale', description: `Return Update: ${updatedOriginalTx.receiptNumber}`, data: updatedOriginalTx })
      );
      saveCustomerToCloud(updatedCustomer).catch(() =>
        addPendingSyncItem({ type: 'customer', description: `Customer Return: ${updatedCustomer.name}`, data: updatedCustomer })
      );
      if (refundDepositRecord) {
        saveCustomerDepositToCloud(refundDepositRecord).catch(() =>
          addPendingSyncItem({ type: 'customer_deposit', description: `Refund Credit: ${customer.name}`, data: refundDepositRecord })
        );
      }
      if (updatedProductsToSync.length > 0) {
        batchSaveProductsToCloud(updatedProductsToSync).catch(() =>
          updatedProductsToSync.forEach((p) =>
            addPendingSyncItem({ type: 'product', description: `Return Restock: ${p.name}`, data: p })
          )
        );
      }
    }

    // 9. Log restocked customer return items in stores/{storeId}/stockLogs
    enrichedItems.forEach((it, idx) => {
      if (it.addedBackToStock && it.quantityReturned > 0) {
        const before = Number(it.stockBeforeReturn ?? 0);
        const after = Number(it.stockAfterReturn ?? before + it.quantityReturned);
        const cleanNote = (reason || '').trim();
        handleRecordStockLog({
          id: `sl-cret-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
          timestamp: nowIso,
          workerId: currentUser.id,
          workerName: currentUser.name,
          itemId: it.productId,
          itemName: it.productName,
          action: 'Return',
          previousQty: before,
          newQty: after,
          difference: after - before,
          note: cleanNote.length >= 3 ? `Customer Return (${returnNumber}): ${cleanNote}` : `Customer Return (${returnNumber})`,
        });
      }
    });

    return returnRecord;
  };

  const handleSaveCustomerComplaint = (complaint: CustomerComplaint) => {
    const nowIso = new Date().toISOString();
    const stamped: CustomerComplaint = {
      ...complaint,
      updatedAt: nowIso,
    };
    setCustomerComplaints((prev) => {
      const idx = prev.findIndex((c) => c.id === stamped.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = stamped;
        return copy;
      }
      return [stamped, ...prev];
    });
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'customer_complaint',
        description: `Complaint ${stamped.complaintNumber}`,
        data: stamped,
      });
    } else {
      saveCustomerComplaintToCloud(stamped).catch(() => {
        addPendingSyncItem({
          type: 'customer_complaint',
          description: `Complaint ${stamped.complaintNumber}`,
          data: stamped,
        });
      });
    }
  };

  const handleRecordSupplierPayment = (
    supplierId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string,
    options?: {
      skipBalanceDeduction?: boolean;
      sourceNameOverride?: string;
      bankAccountId?: string;
      bankAccountName?: string;
    }
  ) => {
    const targetSupplier = suppliersRef.current.find((s) => s.id === supplierId);
    const supplierName = options?.sourceNameOverride || targetSupplier?.name || 'Supplier';
    const nowIso = new Date().toISOString();

    if (!options?.skipBalanceDeduction && amount > 0) {
      const updatedSupplier: Supplier | null = targetSupplier
        ? {
            ...targetSupplier,
            currentBalanceDue: Math.max(0, (targetSupplier.currentBalanceDue || 0) - amount),
            updatedAt: nowIso,
          }
        : null;
      setSuppliers((prev) =>
        prev.map((s) => {
          if (s.id === supplierId) {
            return {
              ...s,
              currentBalanceDue: Math.max(0, (s.currentBalanceDue || 0) - amount),
              updatedAt: nowIso,
            };
          }
          return s;
        })
      );
      if (updatedSupplier) {
        if (canAutoSyncCloud()) {
          saveSupplierToCloud(updatedSupplier).catch(() =>
            addPendingSyncItem({
              type: 'supplier',
              description: `Supplier Payment: ${updatedSupplier.name}`,
              data: updatedSupplier,
            })
          );
        } else {
          addPendingSyncItem({
            type: 'supplier',
            description: `Supplier Payment: ${updatedSupplier.name}`,
            data: updatedSupplier,
          });
        }
      }
    }

    if (amount > 0) {
      const cashEntry: CashTransaction = {
        id: `cash-out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'CASH_OUT',
        category: 'Supplier Cash Payment',
        amount,
        date: nowIso,
        sourceDestination: supplierName,
        referenceNo: reference || `SUP-PAY-${Date.now().toString().slice(-6)}`,
        paymentMethod:
          paymentMethod === 'cheque'
            ? 'cheque'
            : paymentMethod === 'mpesa'
            ? 'mpesa'
            : paymentMethod === 'Bank' || paymentMethod === 'bank_transfer'
            ? 'bank_transfer'
            : 'cash',
        ...(options?.bankAccountId
          ? {
              bankAccountId: options.bankAccountId,
              bankAccountName: options.bankAccountName,
            }
          : {}),
        description: `Accounts payable settlement to ${supplierName}${notes ? ` - ${notes}` : ''}`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        status: 'Completed',
        notes: notes || undefined,
      };
      handleAddCashTransaction(cashEntry);
    }
  };

  const handleSavePurchaseOrder = (
    order: PurchaseOrder,
    options?: { isReceiveStockUpdate?: boolean }
  ) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = order.storeId || effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedOrder: PurchaseOrder = {
      ...order,
      storeId: targetStoreId,
      updatedAt: nowIso,
    };

    setPurchaseOrders((prev) => {
      const exists = prev.some((p) => p.id === stampedOrder.id);
      if (exists) {
        return prev.map((p) => (p.id === stampedOrder.id ? stampedOrder : p));
      }
      return [stampedOrder, ...prev];
    });

    if (options?.isReceiveStockUpdate && Array.isArray(stampedOrder.items) && stampedOrder.items.length > 0) {
      const itemSettings = loadItemSettings(resolvedSettingsStoreId);
      const autoZeroMargin = Boolean(itemSettings?.autoSetSellingPriceZeroMargin);
      const modifiedProducts: Product[] = [];
      const nextProducts = productsRef.current.map((prod) => {
        const matchedLines = stampedOrder.items.filter((it) => it.productId === prod.id);
        if (matchedLines.length === 0) return prod;
        const addedQty = matchedLines.reduce((sum, l) => sum + Math.max(0, Number(l.quantityOrdered) || 0), 0);
        const latestUnitCost = Number(matchedLines[matchedLines.length - 1].unitCost) || 0;
        const nextStock = Math.max(0, (prod.stockQuantity || prod.stock || 0) + addedQty);
        const applyZeroMargin = autoZeroMargin && latestUnitCost > 0;
        const updatedProd: Product = {
          ...prod,
          stockQuantity: nextStock,
          stock: nextStock,
          ...(latestUnitCost > 0 ? { costPrice: latestUnitCost, buyingPrice: latestUnitCost } : {}),
          ...(applyZeroMargin ? { sellingPrice: latestUnitCost, profitMargin: 0 } : {}),
          updatedAt: nowIso,
        };
        modifiedProducts.push(updatedProd);
        return updatedProd;
      });

      if (modifiedProducts.length > 0) {
        productsRef.current = nextProducts;
        setProducts(nextProducts);
        if (canAutoSyncCloud()) {
          batchSaveProductsToCloud(modifiedProducts).catch(() => {
            modifiedProducts.forEach((p) =>
              addPendingSyncItem({
                type: 'product',
                description: `PO Receive Stock: ${p.name}`,
                data: p,
              })
            );
          });
        } else {
          modifiedProducts.forEach((p) =>
            addPendingSyncItem({
              type: 'product',
              description: `PO Receive Stock: ${p.name}`,
              data: p,
            })
          );
        }
      }
    }

    if (canAutoSyncCloud()) {
      savePurchaseOrderToCloud(stampedOrder).catch(() => {
        addPendingSyncItem({
          type: 'purchase_order',
          description: `Save ${stampedOrder.billNumber || stampedOrder.poNumber}`,
          data: stampedOrder,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'purchase_order',
        description: `Save ${stampedOrder.billNumber || stampedOrder.poNumber}`,
        data: stampedOrder,
      });
    }
  };

  const handleDeletePurchaseOrder = (poId: string) => {
    setPurchaseOrders((prev) => prev.filter((p) => p.id !== poId));
    if (canAutoSyncCloud()) {
      deletePurchaseOrderFromCloud(poId).catch(() => {
        addPendingSyncItem({
          type: 'purchase_order',
          description: `Delete Purchase Order (${poId})`,
          data: { id: poId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'purchase_order',
        description: `Delete Purchase Order (${poId})`,
        data: { id: poId, _deleted: true },
      });
    }
  };

  const handleProcessPurchaseReturn = (ret: PurchaseReturnRecord) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = ret.storeId || effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedReturn: PurchaseReturnRecord = {
      ...ret,
      storeId: targetStoreId,
      updatedAt: nowIso,
    };

    setPurchaseReturns((prev) => [stampedReturn, ...prev.filter((r) => r.id !== stampedReturn.id)]);

    // Deduct returned stock quantities
    if (Array.isArray(stampedReturn.items) && stampedReturn.items.length > 0) {
      const modifiedProducts: Product[] = [];
      const nextProducts = productsRef.current.map((prod) => {
        const matched = stampedReturn.items.filter((it) => it.productId === prod.id);
        if (matched.length === 0) return prod;
        const totalOut = matched.reduce((sum, it) => sum + Math.max(0, Number(it.quantityReturned) || 0), 0);
        const nextStock = Math.max(0, (prod.stockQuantity || prod.stock || 0) - totalOut);
        const updatedProd: Product = {
          ...prod,
          stockQuantity: nextStock,
          stock: nextStock,
          updatedAt: nowIso,
        };
        modifiedProducts.push(updatedProd);
        return updatedProd;
      });
      if (modifiedProducts.length > 0) {
        productsRef.current = nextProducts;
        setProducts(nextProducts);
        if (canAutoSyncCloud()) {
          batchSaveProductsToCloud(modifiedProducts).catch(() => {
            modifiedProducts.forEach((p) =>
              addPendingSyncItem({
                type: 'product',
                description: `Debit Note Stock Out: ${p.name}`,
                data: p,
              })
            );
          });
        } else {
          modifiedProducts.forEach((p) =>
            addPendingSyncItem({
              type: 'product',
              description: `Debit Note Stock Out: ${p.name}`,
              data: p,
            })
          );
        }
        const cleanReturnReason = String(stampedReturn.reason || '').trim();
        modifiedProducts.forEach((p, idx) => {
          const matched = stampedReturn.items.filter((it) => it.productId === p.id);
          const totalOut = matched.reduce((sum, it) => sum + Math.max(0, Number(it.quantityReturned) || 0), 0);
          const after = Number(p.stockQuantity ?? p.stock ?? 0);
          const before = after + totalOut;
          handleRecordStockLog({
            id: `sl-pret-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
            storeId: targetStoreId,
            timestamp: nowIso,
            workerId: currentUser.id,
            workerName: currentUser.name,
            itemId: p.id,
            itemName: p.name,
            action: 'Return',
            previousQty: before,
            newQty: after,
            difference: -totalOut,
            note: cleanReturnReason.length >= 3 ? `Supplier Return (${stampedReturn.debitNoteNumber}): ${cleanReturnReason}` : `Supplier Return (${stampedReturn.debitNoteNumber})`,
          });
        });
      }
    }

    // Settlement adjustment: reduce supplier payable OR log Cash-In refund
    if (stampedReturn.settlementMode === 'reduce_payable' && stampedReturn.supplierId && stampedReturn.totalReturnAmount > 0) {
      const targetSupplier = suppliersRef.current.find((s) => s.id === stampedReturn.supplierId);
      const updatedSupplier: Supplier | null = targetSupplier
        ? {
            ...targetSupplier,
            currentBalanceDue: Math.max(
              0,
              (targetSupplier.currentBalanceDue || 0) - stampedReturn.totalReturnAmount
            ),
            updatedAt: nowIso,
          }
        : null;
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === stampedReturn.supplierId
            ? {
                ...s,
                currentBalanceDue: Math.max(
                  0,
                  (s.currentBalanceDue || 0) - stampedReturn.totalReturnAmount
                ),
                updatedAt: nowIso,
              }
            : s
        )
      );
      if (updatedSupplier) {
        if (canAutoSyncCloud()) {
          saveSupplierToCloud(updatedSupplier).catch(() =>
            addPendingSyncItem({
              type: 'supplier',
              description: `Debit Note Payable Offset: ${updatedSupplier.name}`,
              data: updatedSupplier,
            })
          );
        } else {
          addPendingSyncItem({
            type: 'supplier',
            description: `Debit Note Payable Offset: ${updatedSupplier.name}`,
            data: updatedSupplier,
          });
        }
      }
    } else if (stampedReturn.settlementMode === 'cash_refund' && stampedReturn.totalReturnAmount > 0) {
      const cashRefundEntry: CashTransaction = {
        id: `cash-in-dn-${Date.now()}`,
        type: 'CASH_IN',
        category: 'Supplier Purchase Return Refund',
        amount: stampedReturn.totalReturnAmount,
        date: nowIso,
        sourceDestination: stampedReturn.supplierName,
        referenceNo: stampedReturn.debitNoteNumber,
        paymentMethod: 'cash',
        description: `Cash refund from ${stampedReturn.supplierName} (${stampedReturn.debitNoteNumber}): ${stampedReturn.reason}`,
        recordedBy: `${currentUser.name} (${currentUser.role})`,
        status: 'Completed',
        notes: stampedReturn.notes || undefined,
      };
      handleAddCashTransaction(cashRefundEntry);
    }

    if (canAutoSyncCloud()) {
      savePurchaseReturnToCloud(stampedReturn).catch(() => {
        addPendingSyncItem({
          type: 'purchase_return',
          description: `Debit Note ${stampedReturn.debitNoteNumber}`,
          data: stampedReturn,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'purchase_return',
        description: `Debit Note ${stampedReturn.debitNoteNumber}`,
        data: stampedReturn,
      });
    }
  };

  const handleDeletePurchaseReturn = (returnId: string) => {
    setPurchaseReturns((prev) => prev.filter((r) => r.id !== returnId));
    if (canAutoSyncCloud()) {
      deletePurchaseReturnFromCloud(returnId).catch(() => {
        addPendingSyncItem({
          type: 'purchase_return',
          description: `Delete Debit Note (${returnId})`,
          data: { id: returnId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'purchase_return',
        description: `Delete Debit Note (${returnId})`,
        data: { id: returnId, _deleted: true },
      });
    }
  };

  const handleImportCustomers = (newCustomers: Customer[]) => {
    const nowIso = new Date().toISOString();
    setCustomers((prev) => {
      const accepted: Customer[] = [...prev];
      const uniqueNew: Customer[] = [];
      newCustomers.forEach((c) => {
        if (!findDuplicateCustomer(c, accepted)) {
          const stamped: Customer = {
            ...c,
            createdAt: c.createdAt || nowIso,
            updatedAt: c.updatedAt || nowIso,
          };
          accepted.push(stamped);
          uniqueNew.push(stamped);
        }
      });
      if (uniqueNew.length === 0) return prev;
      if (canAutoSyncCloud()) {
        uniqueNew.forEach((c) => saveCustomerToCloud(c).catch(() => {}));
      } else {
        uniqueNew.forEach((c) => addPendingSyncItem({ type: 'customer', description: `Import Customer: ${c.name}`, data: c }));
      }
      return [...prev, ...uniqueNew];
    });
  };

  const handleImportSuppliers = (newSuppliers: Supplier[]) => {
    const nowIso = new Date().toISOString();
    setSuppliers((prev) => {
      const accepted: Supplier[] = [...prev];
      const uniqueNew: Supplier[] = [];
      newSuppliers.forEach((s) => {
        if (!findDuplicateSupplier(s, accepted)) {
          const stamped: Supplier = {
            ...s,
            createdAt: s.createdAt || nowIso,
            updatedAt: s.updatedAt || nowIso,
          };
          accepted.push(stamped);
          uniqueNew.push(stamped);
        }
      });
      if (uniqueNew.length === 0) return prev;
      if (canAutoSyncCloud()) {
        uniqueNew.forEach((s) => saveSupplierToCloud(s).catch(() => {}));
      } else {
        uniqueNew.forEach((s) => addPendingSyncItem({ type: 'supplier', description: `Import Supplier: ${s.name}`, data: s }));
      }
      return [...prev, ...uniqueNew];
    });
  };

  const blockRestrictedWorkerAction = (actionLabel: string) => {
    const message = `Owner/Admin access required — ${actionLabel}. Nothing was changed or added to the offline queue.`;
    setBackupBanner({ message, type: 'error' });
    console.warn(`[RBAC Blocked] ${message}`);
  };

  const handleSaveProduct = (prod: Product) => {
    const currentCatalog = productsRef.current || products;
    const existing = currentCatalog.find((p) => p.id === prod.id);
    if (!existing) {
      if (!isShopOwner && !canEditInventory(currentUser)) {
        blockRestrictedWorkerAction('you do not have permission to add new catalog products');
        return;
      }
    } else {
      const costChanged = Number(prod.costPrice ?? 0) !== Number(existing.costPrice ?? 0);
      const sellChanged = Number(prod.sellingPrice ?? 0) !== Number(existing.sellingPrice ?? 0);
      if (costChanged && !canUpdateCatalogPrice(currentUser, isShopOwner, true)) {
        blockRestrictedWorkerAction('you cannot change permanent product cost prices');
        return;
      }
      if (sellChanged && !canUpdateCatalogPrice(currentUser, isShopOwner, false)) {
        blockRestrictedWorkerAction(
          'you cannot change permanent catalog prices (use the one-time Sale Price override for a single sale)'
        );
        return;
      }
    }
    const nowIso = new Date().toISOString();
    const meta = resolveActiveStoreMeta();
    const stampedProd: Product = {
      ...prod,
      storeId: prod.storeId || meta.storeId,
      workerId: meta.workerId || prod.workerId,
      workerName: meta.workerName || prod.workerName,
      createdAt: prod.createdAt || existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const nameChanged = !existing || normalizeMatchText(stampedProd.name) !== normalizeMatchText(existing.name);
    const skuChanged = !existing || normalizeCodeForMatch(stampedProd.sku) !== normalizeCodeForMatch(existing.sku);
    const barcodeChanged =
      !existing || normalizeCodeForMatch(stampedProd.barcode) !== normalizeCodeForMatch(existing.barcode);
    const qrChanged =
      !existing ||
      normalizeCodeForMatch((stampedProd as any).qrCode) !== normalizeCodeForMatch((existing as any).qrCode);

    if (nameChanged || skuChanged || barcodeChanged || qrChanged) {
      const dupMatch = findDuplicateProduct(
        existing
          ? {
              id: stampedProd.id,
              name: nameChanged ? stampedProd.name : '',
              sku: skuChanged ? stampedProd.sku : '',
              barcode: barcodeChanged ? stampedProd.barcode : '',
              qrCode: qrChanged ? (stampedProd as any).qrCode : '',
            }
          : stampedProd,
        currentCatalog,
        existing ? [existing.id, stampedProd.id] : stampedProd.id
      );
      if (dupMatch) {
        console.warn(
          `Blocked duplicate product save for "${stampedProd.name}" (matched "${dupMatch.existingProduct.name}" via ${dupMatch.matchReason}).`
        );
        return;
      }
    }

    const performSave = async (authorizingRole?: Role, reason?: string) => {
      let finalStampedProd = stampedProd;
      const hadInvalidBlobUrl = isTemporaryBlobUrl(finalStampedProd.imageUrl);
      if (hadInvalidBlobUrl) {
        const preservedExistingImg = isValidPersistentImageUrl(existing?.imageUrl)
          ? existing!.imageUrl
          : '';
        finalStampedProd = { ...finalStampedProd, imageUrl: preservedExistingImg };
      }

      if (
        typeof finalStampedProd.imageUrl === 'string' &&
        finalStampedProd.imageUrl.startsWith('data:image/')
      ) {
        // Always ensure uploaded/captured product photos are compressed to max 300x300 JPEG (~0.7, strictly < 80 KB)
        if (
          finalStampedProd.imageUrl.length > MAX_CLOUD_PRODUCT_IMAGE_CHARS ||
          !finalStampedProd.imageUrl.startsWith('data:image/jpeg')
        ) {
          const compressed = await compressImageDataUrlForCloud(
            finalStampedProd.imageUrl,
            MAX_CLOUD_PRODUCT_IMAGE_CHARS
          ).catch(() => '');
          if (compressed) {
            finalStampedProd = { ...finalStampedProd, imageUrl: compressed };
          } else if (finalStampedProd.imageUrl.length > MAX_CLOUD_PRODUCT_IMAGE_CHARS) {
            finalStampedProd = {
              ...finalStampedProd,
              imageUrl: isValidPersistentImageUrl(existing?.imageUrl) ? existing!.imageUrl : '',
            };
          }
        }

        // Persist permanently to Firebase Storage under stores/{storeId}/products/{productId}.jpg when online;
        // if Storage is unavailable/uninitialized/fails, keep the tiny (< 80 KB) compressed base64 data URL.
        if (
          canAutoSyncCloud() &&
          meta.storeId &&
          finalStampedProd.imageUrl.startsWith('data:image/')
        ) {
          const storageUrl = await uploadProductImageToStorage(
            meta.storeId,
            finalStampedProd.id,
            finalStampedProd.imageUrl
          );
          if (storageUrl && isValidPersistentImageUrl(storageUrl)) {
            finalStampedProd = { ...finalStampedProd, imageUrl: storageUrl };
          }
        }
      }

      unmarkProductDeletedLocally(finalStampedProd.id);
      if (isValidPersistentImageUrl(finalStampedProd.imageUrl)) {
        saveProductImageToIndexedDB(finalStampedProd.id, finalStampedProd.imageUrl);
      } else if (!hadInvalidBlobUrl) {
        deleteProductImageFromIndexedDB(finalStampedProd.id);
      }
      setProducts((prev) => {
        const idx = prev.findIndex((p) => p.id === finalStampedProd.id);
        if (idx > -1) {
          const copy = [...prev];
          const prevImg = copy[idx]?.imageUrl;
          const nextImg =
            hadInvalidBlobUrl &&
            !isValidPersistentImageUrl(finalStampedProd.imageUrl) &&
            isValidPersistentImageUrl(prevImg)
              ? prevImg
              : finalStampedProd.imageUrl;
          copy[idx] = { ...finalStampedProd, imageUrl: nextImg };
          return copy;
        }
        if (findDuplicateProduct(finalStampedProd, prev, finalStampedProd.id)) {
          return prev;
        }
        return [finalStampedProd, ...prev];
      });

      const queuedSyncProd: Product = finalStampedProd;

      // Real-Time Cloud Sync to Firestore (with permanent Storage URL or <80KB compressed base64 fallback)
      if (!canAutoSyncCloud()) {
        addPendingSyncItem({
          type: 'product',
          storeId: meta.storeId,
          description: `Product: ${finalStampedProd.name} (${finalStampedProd.stockQuantity} ${finalStampedProd.unit})`,
          data: queuedSyncProd,
        });
      } else {
        saveProductToCloud(finalStampedProd, meta.storeId).catch(() => {
          addPendingSyncItem({
            type: 'product',
            storeId: meta.storeId,
            description: `Product: ${finalStampedProd.name} (${finalStampedProd.stockQuantity} ${finalStampedProd.unit})`,
            data: queuedSyncProd,
          });
        });
      }

      if (existing && authorizingRole) {
        const diff = computeProductDiff(existing, stampedProd);
        const diffKeys = Object.keys(diff);
        const diffSummary = diffKeys.map(
          (k) => `${k}: ${existing[k as keyof Product]} → ${stampedProd[k as keyof Product]}`
        );

        const log = buildSensitiveActionLog({
          actionType: 'MODIFY_INVENTORY',
          actionTitle: `Modified Product: ${stampedProd.name}`,
          user: currentUser,
          authorizingRole,
          targetId: stampedProd.id,
          targetName: stampedProd.name,
          details: {
            summary: diffSummary.length > 0
              ? `Updated ${diffSummary.join(', ')} on ${stampedProd.name}`
              : `Updated catalog attributes for ${stampedProd.name}`,
            before: existing,
            after: stampedProd,
            diff,
          },
          reason,
          severity: 'high',
        });
        handleRecordAuditLog(log);
      }
    };

    if (existing) {
      const diff = computeProductDiff(existing, stampedProd);
      const diffKeys = Object.keys(diff);
      if (diffKeys.length > 0) {
        const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'MODIFY_INVENTORY');
        const userRoles = getUserRoles(currentUser);

        if (qualifyingRoles.length > 1 || userRoles.length > 1) {
          const diffSummary = diffKeys.map(
            (k) => `${k}: ${existing[k as keyof Product]} → ${stampedProd[k as keyof Product]}`
          );

          setRoleAuthRequest({
            actionType: 'MODIFY_INVENTORY',
            actionTitle: `Modify Product: ${stampedProd.name}`,
            targetId: stampedProd.id,
            targetName: stampedProd.name,
            qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
            user: currentUser,
            diffSummary,
            metadata: { before: existing, after: stampedProd },
            onConfirm: (selectedRole, reason) => {
              performSave(selectedRole, reason);
              setRoleAuthRequest(null);
            },
            onCancel: () => setRoleAuthRequest(null),
          });
          return;
        } else {
          const singleRole = qualifyingRoles[0] || userRoles[0] || 'Staff';
          performSave(singleRole);
          return;
        }
      }
    }

    // New item or unchanged
    performSave();
  };

  const handleBatchImportProducts = (importedProducts: Product[], replaceExisting: boolean) => {
    const nowIso = new Date().toISOString();
    const stampedImports = importedProducts.map((p) => {
      unmarkProductDeletedLocally(p.id);
      if (p.imageUrl && p.imageUrl.trim() !== '') {
        saveProductImageToIndexedDB(p.id, p.imageUrl);
      }
      return {
        ...p,
        createdAt: p.createdAt || nowIso,
        updatedAt: nowIso,
      };
    });

    let removedProductIds: string[] = [];
    let productsToSync: Product[] = stampedImports;

    if (replaceExisting) {
      const keptIds = new Set(stampedImports.map((p) => p.id));
      removedProductIds = (productsRef.current || [])
        .map((p) => p.id)
        .filter((id) => id && !keptIds.has(id));
      if (removedProductIds.length > 0) {
        markProductsDeletedLocally(removedProductIds);
        removedProductIds.forEach((pid) => {
          clearPendingSyncItemsForRecord('product', pid);
          deleteProductImageFromIndexedDB(pid);
        });
      }
      productsRef.current = stampedImports;
      setProducts(stampedImports);
    } else {
      const baseCatalog = productsRef.current || products;
      const acceptedCatalog: Product[] = [...baseCatalog];
      const uniqueNew: Product[] = [];
      stampedImports.forEach((p) => {
        if (!findDuplicateProduct(p, acceptedCatalog)) {
          acceptedCatalog.push(p);
          uniqueNew.push(p);
        }
      });
      productsToSync = uniqueNew;
      if (uniqueNew.length === 0) return;

      const nextList = [...uniqueNew, ...baseCatalog];
      productsRef.current = nextList;
      setProducts(nextList);
    }

    // Sync imported products (and any removed IDs on replaceExisting) to Firestore cloud catalog
    if (!canAutoSyncCloud()) {
      productsToSync.forEach((p) =>
        addPendingSyncItem({
          type: 'product',
          description: `Imported Product: ${p.name}`,
          data: p,
        })
      );
      removedProductIds.forEach((pid) =>
        addPendingSyncItem({
          type: 'product',
          description: `Delete Replaced/Duplicate Product: ${pid}`,
          data: { id: pid, _deleted: true },
        })
      );
    } else {
      if (productsToSync.length > 0) {
        bulkUploadProductsToCloud(productsToSync, undefined, effectiveCloudStoreId || undefined).catch(() => {
          productsToSync.forEach((p) =>
            addPendingSyncItem({
              type: 'product',
              description: `Imported Product: ${p.name}`,
              data: p,
            })
          );
        });
      }
      if (removedProductIds.length > 0) {
        batchDeleteProductsFromCloud(removedProductIds, effectiveCloudStoreId || undefined).catch(() => {
          removedProductIds.forEach((pid) =>
            addPendingSyncItem({
              type: 'product',
              description: `Delete Replaced/Duplicate Product: ${pid}`,
              data: { id: pid, _deleted: true },
            })
          );
        });
      }
    }
  };

  const handleBatchUpdateProducts = async (updatedProducts: Product[], summaryLabel?: string) => {
    if (!updatedProducts || updatedProducts.length === 0) return;
    const nowIso = new Date().toISOString();
    const meta = resolveActiveStoreMeta();
    const deletedCats: string[] = safeGetJSON('retail_pos_deleted_categories', []);
    const assignedCats = new Set(
      updatedProducts.map((p) => (p.category || '').trim().toLowerCase()).filter(Boolean)
    );
    if (deletedCats.some((dc) => assignedCats.has(dc))) {
      safeSetJSON(
        'retail_pos_deleted_categories',
        deletedCats.filter((dc) => !assignedCats.has(dc))
      );
    }

    const stampedUpdates = updatedProducts.map((p) => {
      unmarkProductDeletedLocally(p.id);
      return {
        ...p,
        storeId: p.storeId || meta.storeId,
        workerId: meta.workerId || p.workerId,
        workerName: meta.workerName || p.workerName,
        updatedAt: nowIso,
      };
    });

    void saveAllProductImagesToIndexedDB(stampedUpdates);
    const updatedMap = new Map(stampedUpdates.map((p) => [p.id, p]));
    setProducts((prev) => prev.map((p) => updatedMap.get(p.id) || p));

    if (!canAutoSyncCloud()) {
      stampedUpdates.forEach((p) =>
        addPendingSyncItem({
          type: 'product',
          storeId: meta.storeId,
          description: `Bulk Edit: ${p.name}`,
          data: p,
        })
      );
    } else {
      try {
        await batchSaveProductsToCloud(stampedUpdates, undefined, meta.storeId);
      } catch {
        stampedUpdates.forEach((p) =>
          addPendingSyncItem({
            type: 'product',
            storeId: meta.storeId,
            description: `Bulk Edit: ${p.name}`,
            data: p,
          })
        );
      }
    }

    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'MODIFY_INVENTORY');
    const userRoles = getUserRoles(currentUser);
    const authorizingRole = qualifyingRoles[0] || userRoles[0] || 'Admin';

    const log = buildSensitiveActionLog({
      actionType: 'MODIFY_INVENTORY',
      actionTitle: `Bulk Edit: ${stampedUpdates.length} Products Updated`,
      user: currentUser,
      authorizingRole,
      details: {
        summary: summaryLabel
          ? `Batch updated ${stampedUpdates.length} product(s): ${summaryLabel}`
          : `Batch updated ${stampedUpdates.length} product(s)`,
        metadata: {
          updatedCount: stampedUpdates.length,
          productIds: stampedUpdates.slice(0, 50).map((p) => p.id),
          summary: summaryLabel || '',
        },
      },
      severity: 'high',
    });
    handleRecordAuditLog(log);
  };

  const archiveToRecycleBin = (
    input: Omit<RecycleBinEntry, 'id' | 'deletedAt' | 'expiresAt' | 'deletedBy' | 'storeId' | 'updatedAt'>
  ) => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot archive deleted items to Recycle Bin');
      return;
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const entry: RecycleBinEntry = {
      ...input,
      id: `rb-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      deletedAt: nowIso,
      expiresAt: new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString(),
      deletedBy: currentUser?.name || 'Admin',
      storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
      updatedAt: nowIso,
    };
    setRecycleBin((prev) => {
      const next = [entry, ...prev.filter((e) => {
        const exp = Date.parse(e.expiresAt || '');
        return !Number.isFinite(exp) || exp > nowMs;
      })].slice(0, 200);
      recycleBinRef.current = next;
      return next;
    });
    if (canAutoSyncCloud()) {
      saveRecycleBinEntryToCloud(entry, effectiveCloudStoreId || undefined).catch(() => {
        addPendingSyncItem({
          type: 'recycle_bin',
          description: `Archive deleted ${entry.recordType}: ${entry.title}`,
          data: entry,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'recycle_bin',
        description: `Archive deleted ${entry.recordType}: ${entry.title}`,
        data: entry,
      });
    }
  };

  const handleDeleteProduct = (productId: string) => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot delete catalog products');
      return;
    }
    const existing = products.find((p) => p.id === productId);
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'DELETE_PRODUCT');
    const userRoles = getUserRoles(currentUser);

    const performDelete = (authorizingRole: Role, reason?: string) => {
      if (existing) {
        archiveToRecycleBin({
          recordType: 'product',
          recordId: productId,
          title: existing.name || 'Deleted Product',
          subtitle: `SKU: ${existing.sku || 'N/A'} · Stock: ${Number(existing.stockQuantity || 0)} ${existing.unit || 'pcs'}`,
          amount: Number(existing.sellingPrice || 0),
          payload: existing,
        });
      }
      markProductDeletedLocally(productId);
      clearPendingSyncItemsForRecord('product', productId);
      deleteProductImageFromIndexedDB(productId);
      setProducts((prev) => {
        const nextList = prev.filter((p) => p.id !== productId);
        productsRef.current = nextList;
        return nextList;
      });

      if (!canAutoSyncCloud()) {
        addPendingSyncItem({
          type: 'product',
          description: `Delete Product: ${existing?.name || productId}`,
          data: { id: productId, _deleted: true },
        });
      } else {
        deleteProductFromCloud(productId, effectiveCloudStoreId || undefined).catch(() => {
          addPendingSyncItem({
            type: 'product',
            description: `Delete Product: ${existing?.name || productId}`,
            data: { id: productId, _deleted: true },
          });
        });
      }

      const log = buildSensitiveActionLog({
        actionType: 'DELETE_PRODUCT',
        actionTitle: `Deleted Product: ${existing?.name || productId}`,
        user: currentUser,
        authorizingRole,
        targetId: productId,
        targetName: existing?.name || productId,
        details: {
          summary: `Permanently removed ${existing?.name || 'product'} (SKU: ${existing?.sku || 'N/A'}, Barcode: ${existing?.barcode || 'N/A'}, Stock: ${existing?.stockQuantity || 0}) from store catalog`,
          before: existing || {},
        },
        reason,
        severity: 'critical',
      });
      handleRecordAuditLog(log);
    };

    if (qualifyingRoles.length > 1 || userRoles.length > 1) {
      setRoleAuthRequest({
        actionType: 'DELETE_PRODUCT',
        actionTitle: `Delete Product: ${existing?.name || productId}`,
        targetId: productId,
        targetName: existing?.name || productId,
        qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
        user: currentUser,
        diffSummary: existing ? [
          `SKU: ${existing.sku || 'N/A'}`,
          `Barcode: ${existing.barcode || 'N/A'}`,
          `Category: ${existing.category}`,
          `Selling Price: ${formatMoney(existing.sellingPrice, { currency: activeCurrency })}`,
          `Stock On Hand: ${existing.stockQuantity} units`,
        ] : undefined,
        onConfirm: (selectedRole, reason) => {
          performDelete(selectedRole, reason);
          setRoleAuthRequest(null);
        },
        onCancel: () => setRoleAuthRequest(null),
      });
    } else {
      const singleRole = qualifyingRoles[0] || userRoles[0] || 'Staff';
      performDelete(singleRole);
    }
  };

  const handleBatchDeleteProducts = async (productIds: string[], summaryLabel?: string): Promise<void> => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot batch delete catalog products');
      return;
    }
    const uniqueIds = Array.from(new Set((productIds || []).map((id) => String(id || '').trim()).filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const idSet = new Set(uniqueIds);
    const removedItems = (productsRef.current || []).filter((p) => idSet.has(p.id));
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'DELETE_PRODUCT');
    const userRoles = getUserRoles(currentUser);

    const executeBatchDelete = async (authorizingRole: Role, reason?: string) => {
      markProductsDeletedLocally(uniqueIds);
      uniqueIds.forEach((pid) => {
        clearPendingSyncItemsForRecord('product', pid);
        deleteProductImageFromIndexedDB(pid);
      });

      setProducts((prev) => {
        const nextList = prev.filter((p) => !idSet.has(p.id));
        productsRef.current = nextList;
        return nextList;
      });

      if (!canAutoSyncCloud()) {
        uniqueIds.forEach((pid) => {
          const itemName = removedItems.find((p) => p.id === pid)?.name || pid;
          addPendingSyncItem({
            type: 'product',
            description: `Delete Product: ${itemName}`,
            data: { id: pid, _deleted: true },
          });
        });
      } else {
        try {
          await batchDeleteProductsFromCloud(uniqueIds, effectiveCloudStoreId || undefined);
        } catch {
          uniqueIds.forEach((pid) => {
            const itemName = removedItems.find((p) => p.id === pid)?.name || pid;
            addPendingSyncItem({
              type: 'product',
              description: `Delete Product: ${itemName}`,
              data: { id: pid, _deleted: true },
            });
          });
        }
      }

      const log = buildSensitiveActionLog({
        actionType: 'DELETE_PRODUCT',
        actionTitle: summaryLabel || `Batch Deleted ${uniqueIds.length} Product(s)`,
        user: currentUser,
        authorizingRole,
        details: {
          summary: summaryLabel || `Deleted ${uniqueIds.length} product(s) from store catalog`,
          metadata: {
            deletedCount: uniqueIds.length,
            deletedIds: uniqueIds.slice(0, 50),
            names: removedItems.slice(0, 20).map((p) => p.name),
          },
        },
        reason,
        severity: 'critical',
      });
      handleRecordAuditLog(log);
    };

    if (qualifyingRoles.length > 1 || userRoles.length > 1) {
      return new Promise<void>((resolve) => {
        setRoleAuthRequest({
          actionType: 'DELETE_PRODUCT',
          actionTitle: summaryLabel || `Delete ${uniqueIds.length} Selected Product(s)`,
          targetName: `${uniqueIds.length} catalog item(s)`,
          qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
          user: currentUser,
          diffSummary: removedItems.slice(0, 6).map((p) => `${p.name} (SKU: ${p.sku || 'N/A'}, Stock: ${p.stockQuantity})`),
          onConfirm: async (selectedRole, reason) => {
            setRoleAuthRequest(null);
            await executeBatchDelete(selectedRole, reason);
            resolve();
          },
          onCancel: () => {
            setRoleAuthRequest(null);
            resolve();
          },
        });
      });
    }

    const singleRole = qualifyingRoles[0] || userRoles[0] || 'Staff';
    await executeBatchDelete(singleRole);
  };

  const handleMergeAndDeleteProducts = async (
    updatedPrimaries: Product[],
    removedProductIds: string[],
    summaryLabel?: string
  ): Promise<void> => {
    const uniqueRemovedIds = Array.from(
      new Set((removedProductIds || []).map((id) => String(id || '').trim()).filter(Boolean))
    );
    const removedSet = new Set(uniqueRemovedIds);
    const nowIso = new Date().toISOString();

    const stampedPrimaries = (updatedPrimaries || [])
      .filter((p) => p && p.id && !removedSet.has(p.id))
      .map((p) => {
        unmarkProductDeletedLocally(p.id);
        if (p.imageUrl && p.imageUrl.trim() !== '') {
          saveProductImageToIndexedDB(p.id, p.imageUrl);
        }
        return {
          ...p,
          updatedAt: nowIso,
        };
      });

    const primaryMap = new Map(stampedPrimaries.map((p) => [p.id, p]));

    if (uniqueRemovedIds.length > 0) {
      markProductsDeletedLocally(uniqueRemovedIds);
      uniqueRemovedIds.forEach((pid) => {
        clearPendingSyncItemsForRecord('product', pid);
        deleteProductImageFromIndexedDB(pid);
      });
    }

    setProducts((prev) => {
      const nextList = prev
        .filter((p) => !removedSet.has(p.id))
        .map((p) => primaryMap.get(p.id) || p);
      productsRef.current = nextList;
      return nextList;
    });

    if (!canAutoSyncCloud()) {
      stampedPrimaries.forEach((p) => {
        addPendingSyncItem({
          type: 'product',
          description: `Merged Primary Product: ${p.name}`,
          data: p,
        });
      });
      uniqueRemovedIds.forEach((pid) => {
        addPendingSyncItem({
          type: 'product',
          description: `Delete Duplicate Product: ${pid}`,
          data: { id: pid, _deleted: true },
        });
      });
    } else {
      if (stampedPrimaries.length > 0) {
        try {
          await batchSaveProductsToCloud(stampedPrimaries, undefined, effectiveCloudStoreId || undefined);
        } catch {
          stampedPrimaries.forEach((p) => {
            addPendingSyncItem({
              type: 'product',
              description: `Merged Primary Product: ${p.name}`,
              data: p,
            });
          });
        }
      }
      if (uniqueRemovedIds.length > 0) {
        try {
          await batchDeleteProductsFromCloud(uniqueRemovedIds, effectiveCloudStoreId || undefined);
        } catch {
          uniqueRemovedIds.forEach((pid) => {
            addPendingSyncItem({
              type: 'product',
              description: `Delete Duplicate Product: ${pid}`,
              data: { id: pid, _deleted: true },
            });
          });
        }
      }
    }

    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'MODIFY_INVENTORY');
    const userRoles = getUserRoles(currentUser);
    const authorizingRole = qualifyingRoles[0] || userRoles[0] || 'Admin';

    const log = buildSensitiveActionLog({
      actionType: 'MODIFY_INVENTORY',
      actionTitle: summaryLabel || `Merged & Deleted ${uniqueRemovedIds.length} Duplicate Item(s)`,
      user: currentUser,
      authorizingRole,
      details: {
        summary:
          summaryLabel ||
          `Merged ${stampedPrimaries.length} primary product(s) and permanently removed ${uniqueRemovedIds.length} duplicate entry/entries.`,
        metadata: {
          updatedPrimaryCount: stampedPrimaries.length,
          removedCount: uniqueRemovedIds.length,
          removedIds: uniqueRemovedIds.slice(0, 50),
        },
      },
      severity: 'high',
    });
    handleRecordAuditLog(log);
  };

  const handleDeduplicateCatalog = async () => {
    const result = deduplicateProducts(productsRef.current);
    if (result.removedProductsCount <= 0) {
      return result;
    }

    const removedIds = result.groups.flatMap((g) => g.duplicateItems.map((d) => d.id));
    const primaryIds = new Set(result.groups.map((g) => g.primaryItem.id));
    const updatedPrimaries = result.cleanedProducts.filter((p) => primaryIds.has(p.id));

    await handleMergeAndDeleteProducts(
      updatedPrimaries,
      removedIds,
      `Auto-Deleted ${result.removedProductsCount} Duplicate Item(s) & Merged +${result.mergedStockUnitsTotal} Stock`
    );

    return result;
  };

  const handleRecordStockAuditLog = (entry: StockAuditLog) => {
    const sid = effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedEntry: StockAuditLog = {
      ...entry,
      storeId: entry.storeId || sid,
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    setStockAuditLogs((prev) => {
      if (prev.some((existing) => existing.id === stampedEntry.id)) return prev;
      return [stampedEntry, ...prev];
    });
    if (canAutoSyncCloud()) {
      saveStockAuditLogToCloud(stampedEntry, sid).catch(() => {
        addPendingSyncItem({
          type: 'stock_audit_log',
          description: `Stock Audit: ${stampedEntry.itemName} (${stampedEntry.deltaQty >= 0 ? `+${stampedEntry.deltaQty}` : stampedEntry.deltaQty})`,
          data: stampedEntry,
          storeId: sid,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'stock_audit_log',
        description: `Stock Audit: ${stampedEntry.itemName} (${stampedEntry.deltaQty >= 0 ? `+${stampedEntry.deltaQty}` : stampedEntry.deltaQty})`,
        data: stampedEntry,
        storeId: sid,
      });
    }
  };

  const handleRecordStockLog = (entry: StockLogEntry) => {
    const sid = effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedEntry: StockLogEntry = {
      ...entry,
      storeId: entry.storeId || sid,
      timestamp: entry.timestamp || new Date().toISOString(),
    };
    setStockLogs((prev) => {
      if (prev.some((existing) => existing.id === stampedEntry.id)) return prev;
      return [stampedEntry, ...prev];
    });
    if (canAutoSyncCloud()) {
      saveStockLogToCloud(stampedEntry, sid).catch(() => {
        addPendingSyncItem({
          type: 'stock_log',
          description: `Stock Log (${stampedEntry.action}): ${stampedEntry.itemName} (${stampedEntry.difference >= 0 ? `+${stampedEntry.difference}` : stampedEntry.difference})`,
          data: stampedEntry,
          storeId: sid,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'stock_log',
        description: `Stock Log (${stampedEntry.action}): ${stampedEntry.itemName} (${stampedEntry.difference >= 0 ? `+${stampedEntry.difference}` : stampedEntry.difference})`,
        data: stampedEntry,
        storeId: sid,
      });
    }
  };

  const handleAddRestockRecord = (
    productId: string,
    quantityAdded: number,
    unitCost: number,
    supplierName: string,
    batchNo: string,
    notes: string,
    options?: {
      costUpdateMode?: 'keep' | 'replace' | 'weighted';
      supplierId?: string;
      receiptRef?: string;
      skipExpense?: boolean;
      usedOwnerPin?: boolean;
      skipAuditLog?: boolean;
    }
  ) => {
    if (!canRestock(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot restock inventory');
      return;
    }
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    const safeQty = Math.max(0, Number(quantityAdded) || 0);
    if (safeQty <= 0) return;
    const prevStock = Math.max(0, Number(prod.stockQuantity ?? prod.stock ?? 0) || 0);
    const prevCost = Math.max(0, Number(prod.costPrice ?? prod.buyingPrice ?? 0) || 0);
    const safeUnitCost = Math.max(0, Number(unitCost) || 0);
    const effectiveCostMode = options?.costUpdateMode || 'replace';

    const nextCostPrice =
      effectiveCostMode === 'keep'
        ? prevCost > 0
          ? Math.round(prevCost)
          : Math.round(safeUnitCost)
        : effectiveCostMode === 'weighted'
        ? prevStock <= 0 || prevCost <= 0
          ? Math.round(safeUnitCost || prevCost)
          : safeUnitCost <= 0
          ? Math.round(prevCost)
          : Math.round((prevStock * prevCost + safeQty * safeUnitCost) / (prevStock + safeQty))
        : safeUnitCost > 0
        ? Math.round(safeUnitCost)
        : Math.round(prevCost);

    const recordUnitCost = safeUnitCost > 0 ? safeUnitCost : prevCost;
    const totalCost = safeQty * recordUnitCost;
    const nowIso = new Date().toISOString();
    const resolvedBatch =
      (options?.receiptRef || batchNo || '').trim() ||
      `BATCH-${Math.floor(1000 + Math.random() * 9000)}`;
    const resolvedSupplier = (supplierName || prod.supplierName || 'General Supplier').trim();
    const newStock = prevStock + safeQty;

    const newRestock: RestockRecord = {
      id: `rst-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      productId,
      productName: prod.name,
      quantityAdded: safeQty,
      unitCost: recordUnitCost,
      totalCost,
      supplierName: resolvedSupplier,
      supplierId: options?.supplierId || prod.supplierId,
      date: nowIso,
      receivedBy: `${currentUser.name} (${currentUser.role})`,
      batchNo: resolvedBatch,
      notes,
      movementType: 'IN',
      receiptRef: options?.receiptRef || resolvedBatch,
      previousStock: prevStock,
      newStock,
      previousUnitCost: prevCost,
      costUpdateMode: effectiveCostMode,
    };

    setRestockRecords((prev) => [newRestock, ...prev]);
    if (canAutoSyncCloud()) {
      saveRestockRecordToCloud(newRestock).catch(() => {
        addPendingSyncItem({ type: 'restock', description: `Restock IN: ${prod.name}`, data: newRestock });
      });
    } else {
      addPendingSyncItem({ type: 'restock', description: `Restock IN: ${prod.name}`, data: newRestock });
    }

    if (!options?.skipAuditLog) {
      const cleanNote = (notes || '').trim();
      const safeNote = cleanNote.length >= 3 ? cleanNote : `Restock: ${resolvedSupplier}`;
      handleRecordStockAuditLog({
        id: `sal-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
        productId: prod.id,
        sku: prod.sku || '',
        itemName: prod.name,
        deltaQty: safeQty,
        beforeQty: prevStock,
        afterQty: newStock,
        note: safeNote,
        actorId: currentUser.id,
        actorName: currentUser.name,
        role: currentUser.customRoleTitle || currentUser.role,
        usedOwnerPin: Boolean(options?.usedOwnerPin),
        deviceId: getOrCreateDeviceId(),
        createdAt: nowIso,
      });
      handleRecordStockLog({
        id: `sl-rst-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
        timestamp: nowIso,
        workerId: currentUser.id,
        workerName: currentUser.name,
        itemId: prod.id,
        itemName: prod.name,
        action: 'Quick Restock',
        previousQty: prevStock,
        newQty: newStock,
        difference: safeQty,
        note: safeNote,
      });
    }

    const activeItemSettings = loadItemSettings(resolvedSettingsStoreId);
    const applyZeroMarginPrice = activeItemSettings.autoSetSellingPriceZeroMargin && nextCostPrice > 0;
    const updatedProd: Product = {
      ...prod,
      stockQuantity: newStock,
      stock: newStock,
      costPrice: nextCostPrice,
      supplierName: resolvedSupplier || prod.supplierName,
      supplierId: options?.supplierId || prod.supplierId,
      ...(applyZeroMarginPrice ? { sellingPrice: nextCostPrice, profitMargin: 0 } : {}),
      updatedAt: nowIso,
    };

    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? updatedProd : p))
    );
    if (canAutoSyncCloud()) {
      saveProductToCloud(updatedProd).catch(() => {
        addPendingSyncItem({
          type: 'product',
          description: `Restock: ${updatedProd.name} (${updatedProd.stockQuantity} ${updatedProd.unit})`,
          data: updatedProd,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'product',
        description: `Restock: ${updatedProd.name} (${updatedProd.stockQuantity} ${updatedProd.unit})`,
        data: updatedProd,
      });
    }

    if (!options?.skipExpense && totalCost > 0) {
      const restockExp: Expense = {
        id: `exp-rst-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        date: nowIso.slice(0, 10),
        category: 'Restock',
        description: `Restock Order: ${safeQty}x ${prod.name} (${resolvedSupplier})`,
        amount: totalCost,
        paymentMethod: 'mpesa',
        recordedBy: currentUser.name,
        receiptNo: resolvedBatch,
        recurringType: 'One-Time',
        status: 'Paid',
        updatedAt: nowIso,
      };
      setExpenses((prev) => [restockExp, ...prev]);
      if (canAutoSyncCloud()) {
        saveExpenseToCloud(restockExp).catch(() => {
          addPendingSyncItem({ type: 'expense', description: `Restock Expense: ${prod.name}`, data: restockExp });
        });
      } else {
        addPendingSyncItem({ type: 'expense', description: `Restock Expense: ${prod.name}`, data: restockExp });
      }
    }
  };

  const handleApplyStockAdjustment = (updatedProducts: Product[], audit: StockCountAudit) => {
    if (!isShopOwner && !canPerformStockCountsPermission(currentUser)) {
      blockRestrictedWorkerAction('does not have permission to perform stock counts');
      return;
    }
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'ADJUST_STOCK');
    const userRoles = getUserRoles(currentUser);

    const performAdjustment = (authorizingRole: Role, reason?: string) => {
      const nowIso = new Date().toISOString();
      const adjustedIds = new Set((audit.items || []).map((it) => it.productId));
      const stampedProducts = updatedProducts.map((p) =>
        adjustedIds.has(p.id) ? { ...p, updatedAt: nowIso } : p
      );
      setProducts(stampedProducts);
      const changedItems = stampedProducts.filter((p) => adjustedIds.has(p.id));
      (changedItems.length > 0 ? changedItems : stampedProducts).forEach((p) => {
        if (canAutoSyncCloud()) {
          saveProductToCloud(p).catch(() => {
            addPendingSyncItem({
              type: 'product',
              description: `Stock Adjust: ${p.name}`,
              data: p,
            });
          });
        } else {
          addPendingSyncItem({
            type: 'product',
            description: `Stock Adjust: ${p.name}`,
            data: p,
          });
        }
      });

      const stampedAudit: StockCountAudit = {
        ...audit,
        updatedAt: nowIso,
      };
      setStockAudits((prev) => [stampedAudit, ...prev.filter((a) => a.id !== stampedAudit.id)]);
      if (canAutoSyncCloud()) {
        saveStockCountAuditToCloud(stampedAudit).catch(() => {
          addPendingSyncItem({
            type: 'stock_count_audit',
            description: `Stock Audit: ${stampedAudit.items.length} items`,
            data: stampedAudit,
          });
        });
      } else {
        addPendingSyncItem({
          type: 'stock_count_audit',
          description: `Stock Audit: ${stampedAudit.items.length} items`,
          data: stampedAudit,
        });
      }

      const log = buildSensitiveActionLog({
        actionType: 'ADJUST_STOCK',
        actionTitle: `Stock Adjustment: ${audit.items.length} Products Reconciled`,
        user: currentUser,
        authorizingRole,
        details: {
          summary: `Reconciled shelf inventory count for ${audit.items.length} products (Net Variance: ${audit.totalVarianceCount} units, Total Cost: ${formatMoney(audit.totalVarianceCost, { currency: activeCurrency })})`,
          metadata: {
            auditId: audit.id,
            auditDate: audit.auditDate,
            totalVarianceCount: audit.totalVarianceCount,
            totalVarianceCost: audit.totalVarianceCost,
            itemsCount: audit.items.length,
          },
        },
        reason: reason || audit.notes,
        severity: 'high',
      });
      handleRecordAuditLog(log);

      const baseAuditNote = String(reason || audit.notes || '').trim();
      const sid = effectiveCloudStoreId || getActiveTenantStoreId();
      (audit.items || []).forEach((it, idx) => {
        const diff = Number(it.variance ?? (it.physicalQuantity - it.systemQuantity)) || 0;
        const entryNote =
          baseAuditNote.length >= 3
            ? baseAuditNote
            : diff !== 0
            ? 'Stock count variance'
            : '';
        handleRecordStockLog({
          id: `sl-cnt-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
          storeId: sid,
          timestamp: nowIso,
          workerId: currentUser.id,
          workerName: currentUser.name,
          itemId: it.productId,
          itemName: it.productName,
          action: 'Stock Count',
          previousQty: Number(it.systemQuantity) || 0,
          newQty: Number(it.physicalQuantity) || 0,
          difference: diff,
          note: entryNote,
        });
      });
    };

    if (qualifyingRoles.length > 1 || userRoles.length > 1) {
      setRoleAuthRequest({
        actionType: 'ADJUST_STOCK',
        actionTitle: `Physical Stock Count Reconciliation (${audit.items.length} Items)`,
        targetName: `Stock Count Audit: ${audit.auditDate}`,
        qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
        user: currentUser,
        diffSummary: [
          `Items Checked: ${audit.items.length}`,
          `Total Unit Variance: ${audit.totalVarianceCount}`,
          `Total Variance Value: ${formatMoney(audit.totalVarianceCost, { currency: activeCurrency })}`,
        ],
        onConfirm: (selectedRole, reason) => {
          performAdjustment(selectedRole, reason);
          setRoleAuthRequest(null);
        },
        onCancel: () => setRoleAuthRequest(null),
      });
    } else {
      const singleRole = qualifyingRoles[0] || userRoles[0] || 'Staff';
      performAdjustment(singleRole);
    }
  };

  const handleSingleProductStockAdjust = (
    productId: string,
    newQuantity: number,
    reason: string,
    options?: { usedOwnerPin?: boolean }
  ) => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) return;
    const beforeQty = Number(targetProduct.stockQuantity ?? targetProduct.stock ?? 0);
    const variance = newQuantity - beforeQty;
    const nowIso = new Date().toISOString();
    const updatedProduct = { ...targetProduct, stockQuantity: newQuantity, updatedAt: nowIso };
    const updatedProducts = products.map((p) => (p.id === productId ? updatedProduct : p));
    setProducts(updatedProducts);
    if (canAutoSyncCloud()) {
      saveProductToCloud(updatedProduct).catch(() => {
        addPendingSyncItem({
          type: 'product',
          description: `Audit Adjust: ${updatedProduct.name}`,
          data: updatedProduct,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'product',
        description: `Audit Adjust: ${updatedProduct.name}`,
        data: updatedProduct,
      });
    }

    if (auditUrlProduct && auditUrlProduct.id === productId) {
      setAuditUrlProduct(updatedProduct);
    }

    const cleanNote = (reason || '').trim();
    handleRecordStockAuditLog({
      id: `sal-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
      productId: targetProduct.id,
      sku: targetProduct.sku || '',
      itemName: targetProduct.name,
      deltaQty: variance,
      beforeQty,
      afterQty: newQuantity,
      note: cleanNote.length >= 3 ? cleanNote : 'Physical stock recount adjustment',
      actorId: currentUser.id,
      actorName: currentUser.name,
      role: currentUser.customRoleTitle || currentUser.role,
      usedOwnerPin: Boolean(options?.usedOwnerPin),
      deviceId: getOrCreateDeviceId(),
      createdAt: nowIso,
    });
    handleRecordStockLog({
      id: `sl-adj-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
      timestamp: nowIso,
      workerId: currentUser.id,
      workerName: currentUser.name,
      itemId: targetProduct.id,
      itemName: targetProduct.name,
      action: 'Adjustment',
      previousQty: beforeQty,
      newQty: newQuantity,
      difference: variance,
      note: cleanNote.length >= 3 ? cleanNote : 'Manual stock adjustment',
    });

    const log = buildSensitiveActionLog({
      actionType: 'ADJUST_STOCK',
      actionTitle: `Single Item Audit Adjust: ${targetProduct.name}`,
      user: currentUser,
      authorizingRole: currentUser.role,
      details: {
        summary: `Store manager physical count adjustment for ${targetProduct.name} from ${beforeQty} to ${newQuantity} ${targetProduct.unit} (Variance: ${variance > 0 ? `+${variance}` : variance})`,
        metadata: { productId, previousQuantity: beforeQty, newQuantity, variance },
      },
      reason,
      severity: 'medium',
    });
    handleRecordAuditLog(log);
  };

  const handleAddExpense = (exp: Expense) => {
    if (!canManageExpenses(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot record shop expenses');
      return;
    }
    const stampedExp: Expense = {
      ...exp,
      recordedById: exp.recordedById || currentUser?.id,
      createdById: exp.createdById || exp.recordedById || currentUser?.id,
      recordedByEmail: exp.recordedByEmail || currentUser?.email || undefined,
      updatedAt: exp.updatedAt || new Date().toISOString(),
    };
    setExpenses((prev) => [stampedExp, ...prev]);
    if (!canAutoSyncCloud()) {
      addPendingSyncItem({
        type: 'expense',
        description: `Expense: ${stampedExp.category} (${formatMoney(stampedExp.amount, { currency: activeCurrency })})`,
        data: stampedExp,
      });
    } else {
      saveExpenseToCloud(stampedExp).catch(() => {
        addPendingSyncItem({
          type: 'expense',
          description: `Expense: ${stampedExp.category} (${formatMoney(stampedExp.amount, { currency: activeCurrency })})`,
          data: stampedExp,
        });
      });
    }
  };

  const handleDeleteExpense = (expId: string) => {
    if (!canDeleteExpenses(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot delete shop expenses');
      return;
    }
    const exp = expenses.find((e) => e.id === expId);
    const hasAllExpensesAccess =
      isShopOwner || isShopOwnerRole(currentUser) || canViewAllExpensesPermission(currentUser);
    if (!hasAllExpensesAccess && exp && !isExpenseRecordedByUser(exp, currentUser)) {
      blockRestrictedWorkerAction('cannot delete another worker\'s expense');
      return;
    }
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'DELETE_EXPENSE');
    const userRoles = getUserRoles(currentUser);

    const performDelete = (authorizingRole: Role, reason?: string) => {
      if (exp) {
        archiveToRecycleBin({
          recordType: 'expense',
          recordId: expId,
          title: exp.category || 'Expense',
          subtitle: exp.description || exp.date || 'Recorded Expense',
          amount: Number(exp.amount || 0),
          payload: exp,
        });
      }
      setExpenses((prev) => prev.filter((e) => e.id !== expId));
      if (canAutoSyncCloud()) {
        deleteExpenseFromCloud(expId).catch(() => {});
      }

      const log = buildSensitiveActionLog({
        actionType: 'DELETE_EXPENSE',
        actionTitle: `Deleted Expense: ${exp ? exp.category : 'Record'} (${exp ? formatMoney(exp.amount, { currency: activeCurrency }) : ''})`,
        user: currentUser,
        authorizingRole,
        targetId: expId,
        targetName: exp ? `${exp.category} - ${exp.description || 'Record'}` : expId,
        details: {
          summary: `Deleted ${exp?.category || 'expense'} of ${formatMoney(exp?.amount || 0, { currency: activeCurrency })} (${exp?.description || 'No description'})`,
          before: exp || {},
        },
        reason,
        severity: 'critical',
      });
      handleRecordAuditLog(log);
    };

    if (qualifyingRoles.length > 1 || userRoles.length > 1) {
      setRoleAuthRequest({
        actionType: 'DELETE_EXPENSE',
        actionTitle: `Delete Expense: ${exp ? exp.category : 'Record'} (${exp ? formatMoney(exp.amount, { currency: activeCurrency }) : ''})`,
        targetId: expId,
        targetName: exp ? `${exp.category} - ${exp.description || 'Record'}` : expId,
        qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
        user: currentUser,
        diffSummary: exp ? [
          `Category: ${exp.category}`,
          `Amount: ${formatMoney(exp.amount, { currency: activeCurrency })}`,
          `Description: ${exp.description || 'None'}`,
          `Payment Method: ${exp.paymentMethod}`,
          `Recorded By: ${exp.recordedBy}`,
          `Date: ${exp.date}`,
        ] : undefined,
        metadata: { expense: exp },
        onConfirm: (selectedRole, reason) => {
          performDelete(selectedRole, reason);
          setRoleAuthRequest(null);
        },
        onCancel: () => setRoleAuthRequest(null),
      });
    } else {
      const singleRole = qualifyingRoles[0] || userRoles[0] || 'Staff';
      performDelete(singleRole);
    }
  };

  const handleSaveExpenseCategories = (nextCategories: string[]) => {
    const targetSid =
      effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
    const normalized = saveExpenseCategoriesLocal(nextCategories, targetSid);
    setStoreExpenseCategories(normalized);
    setStoreProfile((prev) =>
      prev
        ? {
            ...prev,
            settings: {
              ...(prev.settings || {}),
              expenseCategories: normalized,
            },
          }
        : prev
    );

    if (isAuthorizedCloudUser(firebaseUser) && !isClientDemoMode) {
      const queueCategoriesSync = () => {
        addPendingSyncItem({
          type: 'expense_categories',
          description: `Expense Categories (${normalized.length})`,
          data: { storeId: targetSid, categories: normalized },
        });
      };
      if (!canAutoSyncCloud()) {
        queueCategoriesSync();
      } else {
        saveExpenseCategoriesToCloud(normalized, targetSid).catch(() => {
          queueCategoriesSync();
        });
      }
    }
  };

  const handleAddExpenseCategory = (name: string) => {
    const cleaned = cleanExpenseCategoryName(name);
    if (!cleaned) return;
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all') return;
    const alreadyExists = storeExpenseCategories.some(
      (c) => getExpenseCategoryComparisonKey(c) === compKey
    );
    if (alreadyExists) return;
    handleSaveExpenseCategories([...storeExpenseCategories, cleaned]);
  };

  const handleRenameExpenseCategory = (
    oldName: string,
    newName: string,
    updatePastRecords: boolean
  ) => {
    const cleaned = cleanExpenseCategoryName(newName);
    if (!cleaned) return;
    const oldKey = getExpenseCategoryComparisonKey(oldName);
    const updatedList = storeExpenseCategories.map((c) =>
      getExpenseCategoryComparisonKey(c) === oldKey ? cleaned : c
    );
    handleSaveExpenseCategories(updatedList);

    if (updatePastRecords) {
      const nowIso = new Date().toISOString();
      const changedExpenses: Expense[] = [];
      const nextExpenses = (expensesRef.current || []).map((exp) => {
        if (
          exp.category === oldName ||
          getExpenseCategoryComparisonKey(exp.category || '') === oldKey
        ) {
          const updatedExp: Expense = { ...exp, category: cleaned, updatedAt: nowIso };
          changedExpenses.push(updatedExp);
          return updatedExp;
        }
        return exp;
      });

      if (changedExpenses.length > 0) {
        expensesRef.current = nextExpenses;
        setExpenses(nextExpenses);
        const targetSid =
          effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
        if (isAuthorizedCloudUser(firebaseUser) && !isClientDemoMode) {
          const queueChangedExpenses = () => {
            changedExpenses.forEach((exp) => {
              addPendingSyncItem({
                type: 'expense',
                description: `Expense Category Rename: ${exp.category}`,
                data: exp,
              });
            });
          };
          if (!canAutoSyncCloud()) {
            queueChangedExpenses();
          } else {
            batchSaveExpensesToCloud(changedExpenses, undefined, targetSid).catch(() => {
              queueChangedExpenses();
            });
          }
        }
      }
    }
  };

  const handleDeleteExpenseCategory = (categoryName: string, reassignTo?: string) => {
    const targetKey = getExpenseCategoryComparisonKey(categoryName);
    const nextList = storeExpenseCategories.filter(
      (c) => getExpenseCategoryComparisonKey(c) !== targetKey
    );
    handleSaveExpenseCategories(nextList);

    if (reassignTo) {
      const cleanedTarget = cleanExpenseCategoryName(reassignTo);
      if (!cleanedTarget) return;
      const nowIso = new Date().toISOString();
      const changedExpenses: Expense[] = [];
      const nextExpenses = (expensesRef.current || []).map((exp) => {
        if (
          exp.category === categoryName ||
          getExpenseCategoryComparisonKey(exp.category || '') === targetKey
        ) {
          const updatedExp: Expense = {
            ...exp,
            category: cleanedTarget,
            updatedAt: nowIso,
          };
          changedExpenses.push(updatedExp);
          return updatedExp;
        }
        return exp;
      });

      if (changedExpenses.length > 0) {
        expensesRef.current = nextExpenses;
        setExpenses(nextExpenses);
        const targetSid =
          effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
        if (isAuthorizedCloudUser(firebaseUser) && !isClientDemoMode) {
          const queueChangedExpenses = () => {
            changedExpenses.forEach((exp) => {
              addPendingSyncItem({
                type: 'expense',
                description: `Expense Category Reassign: ${exp.category}`,
                data: exp,
              });
            });
          };
          if (!canAutoSyncCloud()) {
            queueChangedExpenses();
          } else {
            batchSaveExpensesToCloud(changedExpenses, undefined, targetSid).catch(() => {
              queueChangedExpenses();
            });
          }
        }
      }
    }
  };

  const handleRestoreDefaultExpenseCategories = () => {
    const existingKeys = new Set(
      storeExpenseCategories.map((c) => getExpenseCategoryComparisonKey(c))
    );
    const missingDefaults = DEFAULT_EXPENSE_CATEGORIES.filter(
      (defCat) => !existingKeys.has(getExpenseCategoryComparisonKey(defCat))
    );
    if (missingDefaults.length > 0) {
      handleSaveExpenseCategories([...storeExpenseCategories, ...missingDefaults]);
    }
  };

  const handleAddCashTransaction = (tx: CashTransaction) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = tx.storeId || effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedTx: CashTransaction = {
      ...tx,
      storeId: targetStoreId,
      updatedAt: tx.updatedAt || nowIso,
    };
    setCashTransactions((prev) => [stampedTx, ...prev]);
    if (canAutoSyncCloud()) {
      saveCashTransactionToCloud(stampedTx, targetStoreId).catch(() => {
        addPendingSyncItem({
          type: 'cash_transaction',
          description: `Cash Ledger: ${stampedTx.category} (${stampedTx.referenceNo || stampedTx.id})`,
          data: stampedTx,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'cash_transaction',
        description: `Cash Ledger: ${stampedTx.category} (${stampedTx.referenceNo || stampedTx.id})`,
        data: stampedTx,
      });
    }
  };

  const handleDeleteCashTransaction = (txId: string) => {
    const targetStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    setCashTransactions((prev) => prev.filter((t) => t.id !== txId));
    if (canAutoSyncCloud()) {
      deleteCashTransactionFromCloud(txId, targetStoreId).catch(() => {
        addPendingSyncItem({
          type: 'cash_transaction',
          description: `Delete Cash Entry ${txId}`,
          data: { id: txId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'cash_transaction',
        description: `Delete Cash Entry ${txId}`,
        data: { id: txId, _deleted: true },
      });
    }
  };

  const handleSaveBankAccount = (account: BankAccount) => {
    const nowIso = new Date().toISOString();
    const targetStoreId = account.storeId || effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedAccount: BankAccount = {
      ...account,
      storeId: targetStoreId,
      createdAt: account.createdAt || nowIso,
      updatedAt: nowIso,
    };
    setBankAccounts((prev) => {
      const exists = prev.some((b) => b.id === stampedAccount.id);
      return exists
        ? prev.map((b) => (b.id === stampedAccount.id ? stampedAccount : b))
        : [stampedAccount, ...prev];
    });
    if (canAutoSyncCloud()) {
      saveBankAccountToCloud(stampedAccount, targetStoreId).catch(() => {
        addPendingSyncItem({
          type: 'bank_account',
          description: `Bank Account: ${stampedAccount.name}`,
          data: stampedAccount,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'bank_account',
        description: `Bank Account: ${stampedAccount.name}`,
        data: stampedAccount,
      });
    }
  };

  const handleDeleteBankAccount = (accountId: string) => {
    const targetStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    setBankAccounts((prev) => prev.filter((b) => b.id !== accountId));
    if (canAutoSyncCloud()) {
      deleteBankAccountFromCloud(accountId, targetStoreId).catch(() => {
        addPendingSyncItem({
          type: 'bank_account',
          description: `Delete Bank Account ${accountId}`,
          data: { id: accountId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'bank_account',
        description: `Delete Bank Account ${accountId}`,
        data: { id: accountId, _deleted: true },
      });
    }
  };

  const handleClockIn = (rec: AttendanceRecord) => {
    setAttendanceRecords((prev) => [rec, ...prev]);
  };

  const handleClockOut = (recordId: string, clockOutTime: string) => {
    setAttendanceRecords((prev) =>
      prev.map((rec) => (rec.id === recordId ? { ...rec, clockOutTime } : rec))
    );
  };

  const handleIssueWorkerLoan = (newLoan: WorkerLoan) => {
    setWorkerLoans((prev) => [newLoan, ...prev]);

    // Record expense for loan advance
    const loanExpense: Expense = {
      id: `exp-loan-${Date.now()}`,
      date: newLoan.issueDate,
      category: 'Salaries',
      description: `Worker Loan Advance to ${newLoan.workerName} (${newLoan.loanNumber}) - ${newLoan.purpose}`,
      amount: newLoan.principalAmount,
      paymentMethod: newLoan.disbursementMethod,
      recordedBy: newLoan.approvedBy,
      status: 'Paid',
      receiptNo: newLoan.disbursementRef || newLoan.loanNumber,
      updatedAt: new Date().toISOString(),
    };
    setExpenses((prev) => [loanExpense, ...prev]);
  };

  const handleRepayWorkerLoan = (loanId: string, repayment: WorkerLoanRepayment) => {
    setWorkerLoans((prev) =>
      prev.map((l) => {
        if (l.id === loanId) {
          const updatedRepayments = [repayment, ...l.repayments];
          const newTotalRepaid = l.totalRepaid + repayment.amount;
          const newBalanceDue = Math.max(0, l.principalAmount - newTotalRepaid);
          const newStatus = newBalanceDue <= 0 ? 'Fully Repaid' : l.status;

          return {
            ...l,
            totalRepaid: newTotalRepaid,
            balanceDue: newBalanceDue,
            status: newStatus,
            repayments: updatedRepayments,
          };
        }
        return l;
      })
    );

    // If repayment is cash or mpesa, record as Cash In
    if (repayment.paymentMethod === 'cash' || repayment.paymentMethod === 'mpesa') {
      const cashIn: CashTransaction = {
        id: `ctx-loan-${Date.now()}`,
        type: 'CASH_IN',
        category: 'Other Cash In',
        amount: repayment.amount,
        date: repayment.date,
        sourceDestination: 'Worker Loan Repayment',
        referenceNo: repayment.referenceNo || loanId,
        paymentMethod: repayment.paymentMethod === 'cash' ? 'cash' : 'mpesa',
        description: `Loan repayment received from worker (${repayment.recordedBy})`,
        recordedBy: repayment.recordedBy,
        status: 'Completed',
      };
      handleAddCashTransaction(cashIn);
    }
  };

  const handleUpdateWorkerLoanStatus = (loanId: string, status: WorkerLoan['status']) => {
    setWorkerLoans((prev) =>
      prev.map((l) => (l.id === loanId ? { ...l, status } : l))
    );
  };

  // Financing Facilities (Bank Loans, Chama, SACCO, Mobile Floats) Handlers
  const handleSaveFinancingFacility = (facility: FinancingFacility) => {
    setFinancingFacilities((prev) => {
      const exists = prev.some((f) => f.id === facility.id);
      if (exists) {
        return prev.map((f) => (f.id === facility.id ? facility : f));
      }
      return [facility, ...prev];
    });
  };

  const handleDeleteFinancingFacility = (facilityId: string) => {
    setFinancingFacilities((prev) => prev.filter((f) => f.id !== facilityId));
  };

  const handleRecordFacilityRepayment = (facilityId: string, repayment: FacilityRepayment, autoLogCashOut: boolean = true) => {
    setFinancingFacilities((prev) =>
      prev.map((fac) => {
        if (fac.id === facilityId) {
          const currentRepayments = fac.repayments || [];
          const updatedRepayments = [repayment, ...currentRepayments];
          const newTotalRepaid = (fac.totalRepaid || 0) + repayment.amount;
          const newBalanceRemaining = Math.max(0, fac.totalRepayableAmount - newTotalRepaid);
          const newStatus = newBalanceRemaining <= 0 ? 'Fully Cleared' : fac.status;

          return {
            ...fac,
            totalRepaid: newTotalRepaid,
            balanceRemaining: newBalanceRemaining,
            status: newStatus,
            repayments: updatedRepayments,
          };
        }
        return fac;
      })
    );
  };

  const handleDisburseFacilityFunds = (facilityId: string, additionalAmount: number, refNo: string, autoLogCashIn: boolean = true) => {
    setFinancingFacilities((prev) =>
      prev.map((fac) => {
        if (fac.id === facilityId) {
          const newPrincipal = fac.principalAmount + additionalAmount;
          const interestCalc = (additionalAmount * (fac.interestRatePercentage || 0)) / 100;
          const newTotalRepayable = fac.totalRepayableAmount + additionalAmount + interestCalc;
          const newBalance = Math.max(0, newTotalRepayable - (fac.totalRepaid || 0));

          return {
            ...fac,
            principalAmount: newPrincipal,
            totalRepayableAmount: newTotalRepayable,
            balanceRemaining: newBalance,
            status: 'Active',
          };
        }
        return fac;
      })
    );
  };

  // Multi-Store & Multi-Branch Business Group Handlers
  const handleAddStore = (newStoreData: Omit<StoreLocation, 'id'>) => {
    const newStore: StoreLocation = {
      ...newStoreData,
      id: `store-${Date.now()}`
    };
    setStores((prev) => [...prev, newStore]);
  };

  const handleUpgradeToMultiBranch = async (businessGroupName: string) => {
    if (isClientDemoMode) {
      const cleanName = (businessGroupName || '').trim() || 'Rofani Demo Retail Group';
      setStoreProfile((prev) => (prev ? { ...prev, isMultiBranch: true, businessGroupName: cleanName } : prev));
      setGroupBranches((prev) => {
        const next = prev.map((b) => ({ ...b, isMultiBranch: true, businessGroupName: cleanName }));
        saveCachedGroupBranches(CLIENT_DEMO_STORE_ID, next);
        return next;
      });
      return;
    }
    const primaryId =
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '');
    if (!primaryId) {
      throw new Error('Complete store setup before upgrading to multi-branch mode.');
    }
    const updated = await upgradeStoreToMultiBranchGroup({
      primaryStoreId: primaryId,
      businessGroupName,
      currentProfile: storeProfile,
      fallbackOwnerUid: firebaseUser?.uid || primaryId,
      fallbackOwnerEmail: firebaseUser?.email || storeProfile?.ownerEmail || 'owner@rofanipos.app',
      fallbackStoreName: displayedStoreName,
      fallbackPhone: storeProfile?.phone || currentUser?.phone || '',
    });
    setStoreProfile(updated);
    safeSetJSON('rofani_pos_store_profile', updated);
    setGroupBranches((prev) => {
      const next = [
        updated,
        ...prev
          .filter((b) => b.id !== updated.id)
          .map((b) => ({ ...b, isMultiBranch: true, businessGroupName: updated.businessGroupName })),
      ];
      saveCachedGroupBranches(primaryId, next);
      return next;
    });
  };

  const handleCreateBranchInGroup = async (branchInput: {
    branchName: string;
    branchCode?: string;
    branchCity?: string;
    branchAddress?: string;
    branchPhone?: string;
    branchManagerName?: string;
  }) => {
    if (isClientDemoMode) {
      const nowIso = new Date().toISOString();
      const slug = branchInput.branchName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 18);
      const demoBranchId = `${CLIENT_DEMO_STORE_ID}_br_${slug || Date.now()}`;
      const newDemoBranch: StoreSubscriptionProfile = {
        id: demoBranchId,
        ownerUid: 'demo-owner-uid',
        ownerEmail: 'demo@rofanipos.app',
        storeName: branchInput.branchName.trim(),
        phone: branchInput.branchPhone?.trim() || '+254 734 128 888',
        planType: 'trial',
        subscriptionStatus: 'active',
        expiresAt: new Date(Date.now() + 22 * 86400000).toISOString(),
        referralCode: 'ROFANI-DEMO26',
        isMultiBranch: true,
        businessGroupName: storeProfile?.businessGroupName || 'Rofani Demo Retail Group',
        parentStoreId: CLIENT_DEMO_STORE_ID,
        isBranchStore: true,
        branchCode: branchInput.branchCode || `BR-${groupBranches.length + 1}`,
        branchCity: branchInput.branchCity || 'Nairobi',
        branchAddress: branchInput.branchAddress || 'Branch Outlet',
        branchManagerName: branchInput.branchManagerName || 'Branch Manager',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      try {
        localStorage.setItem(
          resolveTenantStorageKey('retail_pos_products', demoBranchId),
          JSON.stringify(INITIAL_PRODUCTS.slice(0, 24))
        );
        localStorage.setItem(
          resolveTenantStorageKey('retail_pos_transactions', demoBranchId),
          JSON.stringify(buildFreshDemoTransactions().slice(0, 2))
        );
        localStorage.setItem(
          resolveTenantStorageKey('retail_pos_users', demoBranchId),
          JSON.stringify(INITIAL_USERS)
        );
        localStorage.setItem(
          resolveTenantStorageKey('retail_pos_stores', demoBranchId),
          JSON.stringify(buildDemoLocations(newDemoBranch.storeName))
        );
      } catch {}
      setGroupBranches((prev) => {
        const next = [...prev.filter((b) => b.id !== demoBranchId), newDemoBranch];
        saveCachedGroupBranches(CLIENT_DEMO_STORE_ID, next);
        return next;
      });
      return newDemoBranch;
    }

    const primaryId =
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '');
    if (!primaryId) {
      throw new Error('Complete store setup before creating additional branches.');
    }
    const ownerUid = firebaseUser?.uid || storeProfile?.ownerUid || primaryId;
    const ownerEmail = (firebaseUser?.email || storeProfile?.ownerEmail || 'owner@rofanipos.app').toLowerCase();
    const adminStaff = allUsers.filter((u) => hasRole(u, 'Admin'));
    const createdBranch = await createBranchStoreInGroup({
      primaryStoreId: primaryId,
      ownerUid,
      ownerEmail,
      businessGroupName: storeProfile?.businessGroupName || displayedStoreName,
      branchName: branchInput.branchName,
      branchCode: branchInput.branchCode,
      branchCity: branchInput.branchCity,
      branchAddress: branchInput.branchAddress,
      branchPhone: branchInput.branchPhone,
      branchManagerName: branchInput.branchManagerName,
      parentProfile: storeProfile,
      existingGroupBranches:
        groupBranches.length > 0 ? groupBranches : storeProfile ? [storeProfile] : [],
      defaultStaff: adminStaff.length > 0 ? adminStaff : undefined,
    });
    setGroupBranches((prev) => {
      const base = prev.length > 0 ? prev : storeProfile ? [storeProfile] : [];
      const next = [...base.filter((b) => b.id !== createdBranch.id), createdBranch];
      saveCachedGroupBranches(primaryId, next);
      return next;
    });
    return createdBranch;
  };

  const handleSwitchBranchStore = (targetStoreId: string) => {
    const primaryId =
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '');
    if (!primaryId) return;
    const isMainBranch = targetStoreId === primaryId;
    const targetBranch = groupBranches.find((b) => b.id === targetStoreId) || storeProfile;
    const nextScope = isMainBranch
      ? isClientDemoMode
        ? CLIENT_DEMO_STORE_ID
        : isOwnerAccount
        ? OWNER_PRIMARY_STORE_ID
        : primaryId
      : targetStoreId;

    setActiveBranchCloudStoreId(isMainBranch ? null : targetStoreId);
    setActiveBranchStoreIdState(isMainBranch ? null : targetStoreId);
    prevTenantScopeRef.current = nextScope;
    reloadAppStateForTenantScope(nextScope, nextScope === OWNER_PRIMARY_STORE_ID, targetBranch);
    if (isClientDemoMode && targetBranch) {
      setStoreProfile(targetBranch);
    }
    if (targetBranch?.storeName) {
      setStores((prev) =>
        prev.map((s, idx) =>
          idx === 0 || s.id === 'store-main' ? { ...s, name: targetBranch.storeName } : s
        )
      );
    }
    setShowMultiBranchModal(false);
  };

  const handleSyncCrossBranchStaff = async (user: User, targetBranchIds: string[]) => {
    if (isClientDemoMode) {
      const updatedUser: User = {
        ...user,
        assignedBranchIds: targetBranchIds,
        updatedAt: new Date().toISOString(),
      };
      setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
      if (currentUser.id === updatedUser.id) {
        setCurrentUser(updatedUser);
        safeSetJSON('retail_pos_active_user', updatedUser);
      }
      return;
    }

    const fallbackPrimaryBranch =
      primaryCloudStoreId || (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '');
    const allBranchIds =
      groupBranches.length > 0
        ? groupBranches.map((b) => b.id)
        : fallbackPrimaryBranch
        ? [fallbackPrimaryBranch]
        : [];
    if (allBranchIds.length === 0) return;
    const updatedUser = await syncCrossBranchStaffAssignment({
      user,
      targetBranchIds,
      allBranchIds,
    });
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (currentUser.id === updatedUser.id) {
      setCurrentUser(updatedUser);
      safeSetJSON('retail_pos_active_user', updatedUser);
    }
  };

  const handleStartClientDemo = () => {
    try {
      localStorage.setItem(CLIENT_DEMO_MODE_KEY, '1');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('demo', '1');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {}
    const { mainProfile, branches } = seedClientDemoSandbox();
    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setIsClientDemoMode(true);
    setStoreProfile(mainProfile);
    setGroupBranches(branches);
    prevTenantScopeRef.current = CLIENT_DEMO_STORE_ID;
    reloadAppStateForTenantScope(CLIENT_DEMO_STORE_ID, false, mainProfile);
    setIsTerminalLocked(false);
    setActiveTab('pos');
  };

  const handleResetClientDemo = () => {
    const { mainProfile, branches } = seedClientDemoSandbox();
    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setStoreProfile(mainProfile);
    setGroupBranches(branches);
    prevTenantScopeRef.current = CLIENT_DEMO_STORE_ID;
    reloadAppStateForTenantScope(CLIENT_DEMO_STORE_ID, false, mainProfile);
    setIsTerminalLocked(false);
  };

  const handleExitClientDemo = () => {
    try {
      localStorage.removeItem(CLIENT_DEMO_MODE_KEY);
      clearClientDemoStorage();
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (url.searchParams.has('demo')) {
          url.searchParams.delete('demo');
          window.history.replaceState({}, '', url.toString());
        }
      }
    } catch {}

    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setIsClientDemoMode(false);

    if (firebaseUser && isAuthorizedCloudUser(firebaseUser)) {
      const nextScope = isOwnerCloudUser(firebaseUser)
        ? OWNER_PRIMARY_STORE_ID
        : getStoreIdForUser(firebaseUser) || UNAUTHENTICATED_SCOPE_ID;
      prevTenantScopeRef.current = nextScope;
      reloadAppStateForTenantScope(nextScope, isOwnerCloudUser(firebaseUser));
    } else if (
      allowOfflineOwnerMode &&
      typeof window !== 'undefined' &&
      localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1'
    ) {
      prevTenantScopeRef.current = OWNER_PRIMARY_STORE_ID;
      reloadAppStateForTenantScope(OWNER_PRIMARY_STORE_ID, true);
    } else {
      prevTenantScopeRef.current = UNAUTHENTICATED_SCOPE_ID;
      reloadAppStateForTenantScope(UNAUTHENTICATED_SCOPE_ID, false);
    }
  };

  const handleUpdateStoreName = (nextName: string) => {
    const trimmed = (nextName || '').trim();
    const normalizedName = !trimmed || isLegacyRofaniStoreBrand(trimmed) ? 'Rofani POS' : trimmed;
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      { storeName: normalizedName },
      { allowClearKeys: ['storeName'] }
    );
    if (saveRes.quotaExceeded) {
      setBackupBanner({
        type: 'error',
        message: 'Browser storage is near capacity — store name saved to Cloud/IndexedDB, please clean temporary caches in Store Settings.',
      });
    }
    setStores((prev) =>
      prev.map((s, idx) =>
        s.id === activeStoreId || s.id === 'store-main' || (idx === 0 && s.isMainBranch)
          ? { ...s, name: normalizedName }
          : s
      )
    );
    if (!activeBranchStoreId || activeBranchStoreId === primaryCloudStoreId) {
      setStoreProfile((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          storeName: normalizedName,
          storeSettings: saveRes.settings,
          updatedAt: new Date().toISOString(),
        };
        safeSetJSON('rofani_pos_store_profile', updated);
        return updated;
      });
    }
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? { ...b, storeName: normalizedName, storeSettings: saveRes.settings }
          : b
      )
    );
    if (!isClientDemoMode && targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      updateStoreProfileDetails(targetCloudStoreId, {
        storeName: normalizedName,
        storeSettings: saveRes.settings,
      }).catch(() => {});
    }
  };

  const handleUpdateStorePhone = async (nextPhone: string) => {
    const cleanPhone = (nextPhone || '').trim();
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      { phone: cleanPhone },
      { allowClearKeys: ['phone'] }
    );
    setStores((prev) =>
      prev.map((s, idx) =>
        s.id === activeStoreId || s.id === 'store-main' || (idx === 0 && s.isMainBranch)
          ? { ...s, phone: cleanPhone }
          : s
      )
    );
    if (!activeBranchStoreId || activeBranchStoreId === primaryCloudStoreId) {
      setStoreProfile((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          phone: cleanPhone,
          storeSettings: saveRes.settings,
          updatedAt: new Date().toISOString(),
        };
        safeSetJSON('rofani_pos_store_profile', updated);
        return updated;
      });
    }
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? { ...b, phone: cleanPhone, storeSettings: saveRes.settings }
          : b
      )
    );
    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__' &&
      isAuthorizedCloudUser(firebaseUser)
    ) {
      await updateStoreProfileDetails(targetCloudStoreId, {
        phone: cleanPhone,
        storeSettings: saveRes.settings,
      }).catch(() => {});
    }
  };

  const handleUpdatePaybillTillNumber = async (nextPaybill: string) => {
    const cleanPaybill = (nextPaybill || '').trim();
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      {
        paybillTillNumber: cleanPaybill,
        tillNumber: cleanPaybill,
        mpesaTill: cleanPaybill,
      },
      { allowClearKeys: ['paybillTillNumber', 'tillNumber', 'mpesaTill'] }
    );
    if (!activeBranchStoreId || activeBranchStoreId === primaryCloudStoreId) {
      setStoreProfile((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          mpesaShortcode: cleanPaybill,
          tillNumber: cleanPaybill,
          mpesaTill: cleanPaybill,
          storeSettings: saveRes.settings,
          updatedAt: new Date().toISOString(),
        };
        safeSetJSON('rofani_pos_store_profile', updated);
        void saveToIDB(`rofani_idb_store_profile_${targetCloudStoreId}`, updated);
        return updated;
      });
    }
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? {
              ...b,
              mpesaShortcode: cleanPaybill,
              tillNumber: cleanPaybill,
              mpesaTill: cleanPaybill,
              storeSettings: saveRes.settings,
            }
          : b
      )
    );
    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__' &&
      isAuthorizedCloudUser(firebaseUser)
    ) {
      await updateStoreProfileDetails(targetCloudStoreId, {
        mpesaShortcode: cleanPaybill,
        tillNumber: cleanPaybill,
        mpesaTill: cleanPaybill,
        storeSettings: saveRes.settings,
      }).catch(() => {});
    }
  };

  const lastSettingsRefreshAtRef = useRef<number>(0);

  const handleRefreshStoreSettingsFromCloudAndLocal = useCallback(
    async (force = false) => {
      const targetCloudStoreId =
        effectiveCloudStoreId ||
        primaryCloudStoreId ||
        getActiveTenantStoreId();
      if (!targetCloudStoreId || targetCloudStoreId === UNAUTHENTICATED_SCOPE_ID) return;

      const now = Date.now();
      if (!force && now - lastSettingsRefreshAtRef.current < 4000) {
        return;
      }
      lastSettingsRefreshAtRef.current = now;

      const [idbSettings, idbProfile] = await Promise.all([
        readStoreSettingsFromIDB(targetCloudStoreId).catch(() => null),
        readStoreProfileFromIDB(targetCloudStoreId).catch(() => null),
      ]);

      let cloudProfile: StoreSubscriptionProfile | null = null;
      if (
        !isClientDemoMode &&
        isAuthorizedCloudUser(firebaseUser) &&
        canAttemptCloudRead()
      ) {
        try {
          cloudProfile = await fetchStoreProfile(targetCloudStoreId, {
            forceRefresh: force,
          });
        } catch {}
      }

      const currentProf = storeProfileRef.current;
      let mergedProf: StoreSubscriptionProfile | null = currentProf;
      if (idbProfile) {
        mergedProf = mergedProf
          ? mergeStoreProfilesNonEmpty(mergedProf, idbProfile)
          : idbProfile;
      }
      if (cloudProfile) {
        mergedProf = mergedProf
          ? mergeStoreProfilesNonEmpty(mergedProf, cloudProfile)
          : cloudProfile;
      }

      const unifiedLocal = await hydrateUnifiedStoreSettingsFromIDB(
        targetCloudStoreId,
        mergedProf,
        storesRef.current[0]
      );
      const mergedSettings = idbSettings
        ? mergeStoreSettingsNonEmpty(idbSettings, unifiedLocal)
        : unifiedLocal;
      saveUnifiedStoreSettingsLocal(targetCloudStoreId, mergedSettings);

      if (mergedProf) {
        const resolvedTill =
          mergedSettings.paybillTillNumber ||
          mergedSettings.tillNumber ||
          mergedSettings.mpesaTill ||
          mergedProf.mpesaShortcode ||
          '';
        const resolvedAddr =
          mergedSettings.address ||
          mergedSettings.location ||
          mergedProf.locationPin?.address ||
          mergedProf.branchAddress ||
          '';
        const nextProf: StoreSubscriptionProfile = {
          ...mergedProf,
          ...(mergedSettings.storeName ? { storeName: mergedSettings.storeName } : {}),
          ...(mergedSettings.phone ? { phone: mergedSettings.phone } : {}),
          ...(mergedSettings.kraPin ? { kraPin: mergedSettings.kraPin } : {}),
          ...(resolvedTill
            ? {
                mpesaShortcode: resolvedTill,
                tillNumber: resolvedTill,
                mpesaTill: resolvedTill,
              }
            : {}),
          ...(resolvedAddr
            ? {
                branchAddress: resolvedAddr,
                address: resolvedAddr,
                location: resolvedAddr,
              }
            : {}),
          ...(mergedSettings.city ? { branchCity: mergedSettings.city } : {}),
          ...(mergedSettings.businessType ? { businessType: mergedSettings.businessType } : {}),
          ...(mergedSettings.businessTypes?.length
            ? { businessTypes: mergedSettings.businessTypes }
            : {}),
          ...(mergedSettings.customBusinessLines?.length
            ? { customBusinessLines: mergedSettings.customBusinessLines }
            : {}),
          locationPin: {
            ...(mergedProf.locationPin || {}),
            address: resolvedAddr,
            city:
              mergedSettings.city ||
              mergedProf.locationPin?.city ||
              mergedProf.branchCity ||
              '',
            country: mergedSettings.country || mergedProf.locationPin?.country || 'Kenya',
            landmarkNote:
              mergedSettings.landmarkNote || mergedProf.locationPin?.landmarkNote,
            latitude:
              mergedSettings.latitude !== undefined
                ? mergedSettings.latitude
                : mergedProf.locationPin?.latitude ?? null,
            longitude:
              mergedSettings.longitude !== undefined
                ? mergedSettings.longitude
                : mergedProf.locationPin?.longitude ?? null,
            googleMapsUrl:
              mergedSettings.googleMapsUrl || mergedProf.locationPin?.googleMapsUrl,
          },
          storeSettings: mergedSettings,
        };
        setStoreProfile(nextProf);
        safeSetJSON('rofani_pos_store_profile', nextProf);
        void saveToIDB(`rofani_idb_store_profile_${targetCloudStoreId}`, nextProf);
        setGroupBranches((prev) =>
          prev.map((b) => (b.id === targetCloudStoreId ? mergeStoreProfilesNonEmpty(b, nextProf) : b))
        );
      }

      setStores((prev) =>
        prev.map((s, idx) =>
          s.id === activeStoreId ||
          s.id === targetCloudStoreId ||
          s.id === 'store-main' ||
          (idx === 0 && s.isMainBranch)
            ? {
                ...s,
                name: mergedSettings.storeName || s.name,
                phone: mergedSettings.phone || s.phone,
                address: mergedSettings.address || mergedSettings.location || s.address,
                city: mergedSettings.city || s.city,
                country: mergedSettings.country || s.country,
                landmarkNote: mergedSettings.landmarkNote || s.landmarkNote,
                latitude:
                  mergedSettings.latitude !== undefined
                    ? mergedSettings.latitude
                    : s.latitude,
                longitude:
                  mergedSettings.longitude !== undefined
                    ? mergedSettings.longitude
                    : s.longitude,
                googleMapsUrl: mergedSettings.googleMapsUrl || s.googleMapsUrl,
                whatsappPhone: mergedSettings.whatsappPhone || s.whatsappPhone,
              }
            : s
        )
      );
    },
    [effectiveCloudStoreId, primaryCloudStoreId, isClientDemoMode, firebaseUser, activeStoreId]
  );

  const handleSaveStoreIdentity = async (params: {
    storeName: string;
    phone: string;
    paybillTillNumber: string;
    kraPin: string;
  }): Promise<{ syncedToCloud: boolean; queuedOffline: boolean }> => {
    const trimmedName = (params.storeName || '').trim();
    const cleanName = !trimmedName || isLegacyRofaniStoreBrand(trimmedName) ? 'Rofani POS' : trimmedName;
    const cleanPhone = (params.phone || '').trim();
    const cleanPaybill = (params.paybillTillNumber || '').trim();
    const cleanPin = (params.kraPin || '').trim().toUpperCase();
    const nowIso = new Date().toISOString();
    const targetCloudStoreId = effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();

    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      {
        storeName: cleanName,
        phone: cleanPhone,
        paybillTillNumber: cleanPaybill,
        tillNumber: cleanPaybill,
        mpesaTill: cleanPaybill,
        kraPin: cleanPin,
        updatedAt: nowIso,
      },
      { allowClearKeys: ['storeName', 'phone', 'paybillTillNumber', 'tillNumber', 'mpesaTill', 'kraPin'] }
    );

    setStores((prev) =>
      prev.map((s, idx) =>
        s.id === activeStoreId ||
        s.id === targetCloudStoreId ||
        s.id === 'store-main' ||
        (idx === 0 && s.isMainBranch)
          ? { ...s, name: cleanName, phone: cleanPhone }
          : s
      )
    );

    if (!activeBranchStoreId || activeBranchStoreId === primaryCloudStoreId) {
      setStoreProfile((prev) => {
        if (!prev) return prev;
        const updated: StoreSubscriptionProfile = {
          ...prev,
          storeName: cleanName,
          phone: cleanPhone,
          mpesaShortcode: cleanPaybill,
          tillNumber: cleanPaybill,
          mpesaTill: cleanPaybill,
          kraPin: cleanPin,
          storeSettings: saveRes.settings,
          updatedAt: nowIso,
        };
        safeSetJSON('rofani_pos_store_profile', updated);
        void saveToIDB(`rofani_idb_store_profile_${targetCloudStoreId}`, updated);
        return updated;
      });
    }

    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? {
              ...b,
              storeName: cleanName,
              phone: cleanPhone,
              mpesaShortcode: cleanPaybill,
              tillNumber: cleanPaybill,
              mpesaTill: cleanPaybill,
              kraPin: cleanPin,
              storeSettings: saveRes.settings,
              updatedAt: nowIso,
            }
          : b
      )
    );

    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__' &&
      isAuthorizedCloudUser(firebaseUser)
    ) {
      try {
        await updateStoreProfileDetails(targetCloudStoreId, {
          storeName: cleanName,
          phone: cleanPhone,
          mpesaShortcode: cleanPaybill,
          tillNumber: cleanPaybill,
          mpesaTill: cleanPaybill,
          kraPin: cleanPin,
          storeSettings: saveRes.settings,
        });
        return { syncedToCloud: getIsOnline(), queuedOffline: !getIsOnline() };
      } catch {
        return { syncedToCloud: false, queuedOffline: true };
      }
    }
    return { syncedToCloud: false, queuedOffline: false };
  };

  const activeBusinessTypes: BusinessTypeId[] = (() => {
    const profileSource = activeBranchProfile || storeProfile;
    const fromProfile = profileSource?.storeSettings?.businessTypes || profileSource?.businessTypes;
    if (Array.isArray(fromProfile) && fromProfile.some((v) => isValidBusinessTypeId(v))) {
      return normalizeBusinessTypesList(fromProfile, profileSource?.businessType);
    }
    const scopedSaved = safeGetJSON<BusinessTypeId[]>(
      getScopedSettingKey('rofani_pos_business_types', resolvedSettingsStoreId),
      []
    );
    if (Array.isArray(scopedSaved) && scopedSaved.some((v) => isValidBusinessTypeId(v))) {
      return normalizeBusinessTypesList(scopedSaved, profileSource?.businessType);
    }
    const unscopedSaved = safeGetJSON<BusinessTypeId[]>('rofani_pos_business_types', []);
    if (Array.isArray(unscopedSaved) && unscopedSaved.some((v) => isValidBusinessTypeId(v))) {
      return normalizeBusinessTypesList(unscopedSaved, profileSource?.businessType);
    }
    const singleFallback =
      profileSource?.storeSettings?.businessType ||
      profileSource?.businessType ||
      safeGetJSON<string>(
        getScopedSettingKey('rofani_pos_business_type', resolvedSettingsStoreId),
        ''
      ) ||
      safeGetJSON<string>('rofani_pos_business_type', DEFAULT_BUSINESS_TYPE);
    return normalizeBusinessTypesList([singleFallback], DEFAULT_BUSINESS_TYPE);
  })();

  const activeBusinessType: BusinessTypeId = activeBusinessTypes[0] || DEFAULT_BUSINESS_TYPE;

  const activeCustomBusinessLines: string[] = (() => {
    const profileSource = activeBranchProfile || storeProfile;
    const fromProfile =
      profileSource?.storeSettings?.customBusinessLines ?? profileSource?.customBusinessLines;
    if (Array.isArray(fromProfile)) {
      return normalizeCustomBusinessLines(fromProfile);
    }
    const scopedCustom = safeGetJSON<string[]>(
      getScopedSettingKey('rofani_pos_custom_business_lines', resolvedSettingsStoreId),
      []
    );
    if (Array.isArray(scopedCustom) && scopedCustom.length > 0) {
      return normalizeCustomBusinessLines(scopedCustom);
    }
    return normalizeCustomBusinessLines(safeGetJSON<string[]>('rofani_pos_custom_business_lines', []));
  })();

  const handleLoadRecommendedCategories = (
    targetBusinessTypes: BusinessTypeId | BusinessTypeId[],
    customLines?: string[],
    options?: { replaceBlankInitial?: boolean }
  ) => {
    const selectedList = normalizeBusinessTypesList(targetBusinessTypes, activeBusinessType);
    const resolvedCustomLines = normalizeCustomBusinessLines(
      customLines !== undefined ? customLines : activeCustomBusinessLines
    );
    const combinedExp = getCombinedBusinessTypeExperience(selectedList, resolvedCustomLines);
    const currentList = Array.isArray(categories) ? categories : [];
    const initialIds = new Set(INITIAL_CATEGORIES.map((c) => c.id));
    const hasOnlyUntouchedInitial =
      currentList.length > 0 && currentList.every((c) => c && initialIds.has(c.id));

    const useCleanSeed =
      Boolean(options?.replaceBlankInitial) &&
      productsRef.current.length === 0 &&
      (hasOnlyUntouchedInitial || currentList.length === 0);

    const merged = mergeStarterCategoriesMulti(
      useCleanSeed ? [] : currentList,
      selectedList,
      resolvedCustomLines,
      { prioritizeNew: true }
    );

    safeSetJSON('retail_pos_categories_v2', merged.nextCategories);
    setCategories(merged.nextCategories);

    if (combinedExp.suggestExpiryTracking && !shopControls.enableExpiryAlerts) {
      const nextControls = saveShopProtectionSettingsLocal(
        { ...shopControls, enableExpiryAlerts: true },
        resolvedSettingsStoreId
      );
      if (
        !isClientDemoMode &&
        resolvedSettingsStoreId &&
        resolvedSettingsStoreId !== '__unauthenticated__'
      ) {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: resolvedSettingsStoreId,
          description: 'Shop Protection Controls',
          data: {
            id: 'shop_controls',
            collection: 'settings',
            settingId: 'shop_controls',
            payload: nextControls,
          },
        });
      }
    }

    return {
      addedCategoriesCount: merged.addedCategoriesCount,
      addedSubcategoriesCount: merged.addedSubcategoriesCount,
    };
  };

  const handleUpdateBusinessTypes = async (
    nextTypes: BusinessTypeId[],
    nextCustomLines?: string[]
  ) => {
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    const normalizedTypes = normalizeBusinessTypesList(nextTypes, activeBusinessType);
    const normalizedCustom = normalizeCustomBusinessLines(
      nextCustomLines !== undefined ? nextCustomLines : activeCustomBusinessLines
    );
    const primaryType = normalizedTypes[0] || DEFAULT_BUSINESS_TYPE;

    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      {
        businessType: primaryType,
        businessTypes: normalizedTypes,
        customBusinessLines: normalizedCustom,
      },
      { allowClearKeys: ['businessTypes', 'customBusinessLines'] }
    );

    setStoreProfile((prev) => {
      if (!prev) return prev;
      const updated: StoreSubscriptionProfile = {
        ...prev,
        businessType: primaryType,
        businessTypes: normalizedTypes,
        customBusinessLines: normalizedCustom,
        storeSettings: saveRes.settings,
        updatedAt: new Date().toISOString(),
      };
      safeSetJSON('rofani_pos_store_profile', updated);
      void saveToIDB(`rofani_idb_store_profile_${targetCloudStoreId}`, updated);
      return updated;
    });
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? {
              ...b,
              businessType: primaryType,
              businessTypes: normalizedTypes,
              customBusinessLines: normalizedCustom,
              storeSettings: saveRes.settings,
            }
          : b
      )
    );

    const combinedExp = getCombinedBusinessTypeExperience(normalizedTypes, normalizedCustom);
    if (combinedExp.suggestExpiryTracking && !shopControls.enableExpiryAlerts) {
      const nextControls = saveShopProtectionSettingsLocal(
        { ...shopControls, enableExpiryAlerts: true },
        resolvedSettingsStoreId
      );
      if (
        !isClientDemoMode &&
        resolvedSettingsStoreId &&
        resolvedSettingsStoreId !== '__unauthenticated__'
      ) {
        addPendingSyncItem({
          type: 'store_settings',
          storeId: resolvedSettingsStoreId,
          description: 'Shop Protection Controls',
          data: {
            id: 'shop_controls',
            collection: 'settings',
            settingId: 'shop_controls',
            payload: nextControls,
          },
        });
      }
    }

    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__'
    ) {
      addPendingSyncItem({
        type: 'store_profile',
        storeId: targetCloudStoreId,
        description: 'Business Types & Store Settings',
        data: {
          id: targetCloudStoreId,
          storeId: targetCloudStoreId,
          updates: {
            businessType: primaryType,
            businessTypes: normalizedTypes,
            customBusinessLines: normalizedCustom,
            storeSettings: saveRes.settings,
          },
        },
      });
    }
  };

  const handleUpdateBusinessType = async (nextType: BusinessTypeId) => {
    await handleUpdateBusinessTypes([nextType], activeCustomBusinessLines);
  };

  const handleUpdateShopFeatures = async (nextFeatures: ShopFeaturesConfig) => {
    const targetStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    const normalized = syncShopFeaturesToModuleSettings(nextFeatures, resolvedSettingsStoreId);
    const saveRes = saveUnifiedStoreSettingsLocal(
      targetStoreId,
      {
        features: normalized,
        receiptLogoUrl: normalized.receiptShopLogoUrl || '',
      },
      { allowClearKeys: ['receiptLogoUrl'] }
    );

    setStoreProfile((prev) => {
      if (!prev) return prev;
      const updated: StoreSubscriptionProfile = {
        ...prev,
        features: normalized,
        taxMode: normalized.enableTax ? 'vat' : 'none',
        transactionWiseTax: normalized.enableTax,
        storeSettings: saveRes.settings,
        updatedAt: new Date().toISOString(),
      };
      safeSetJSON('rofani_pos_store_profile', updated);
      return updated;
    });
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetStoreId
          ? {
              ...b,
              features: normalized,
              taxMode: normalized.enableTax ? 'vat' : 'none',
              transactionWiseTax: normalized.enableTax,
              storeSettings: saveRes.settings,
            }
          : b
      )
    );

    if (
      !isClientDemoMode &&
      targetStoreId &&
      targetStoreId !== '__unauthenticated__'
    ) {
      addPendingSyncItem({
        type: 'store_profile',
        storeId: targetStoreId,
        description: 'Store Features Configuration',
        data: {
          id: targetStoreId,
          storeId: targetStoreId,
          updates: { features: normalized },
        },
      });
    }
  };

  const handleUpdateCompanySettings = async (payload: CompanyCustomizationPayload) => {
    if (!isShopOwner) return;
    const targetStoreScope = resolvedSettingsStoreId || 'default';
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();

    const cleanName = payload.storeName?.trim()
      ? isLegacyRofaniStoreBrand(payload.storeName.trim())
        ? 'Rofani POS'
        : payload.storeName.trim()
      : undefined;
    const cleanPhone = payload.phone !== undefined ? payload.phone.trim() : undefined;

    const allowClearKeys: Array<keyof import('./types').StoreSettingsData> = [
      'address',
      'city',
      'country',
      'landmarkNote',
      'latitude',
      'longitude',
      'googleMapsUrl',
      'supplierOrderNote',
      'whatsappPhone',
    ];
    if (cleanName) allowClearKeys.push('storeName');
    if (cleanPhone !== undefined) allowClearKeys.push('phone');

    const currentExistingSettings = loadUnifiedStoreSettings(
      targetCloudStoreId,
      storeProfileRef.current,
      storesRef.current[0]
    );
    const preservedTill =
      storeProfileRef.current?.mpesaShortcode ||
      storeProfileRef.current?.tillNumber ||
      storeProfileRef.current?.mpesaTill ||
      currentExistingSettings.paybillTillNumber ||
      currentExistingSettings.tillNumber ||
      currentExistingSettings.mpesaTill ||
      '';
    const preservedTypes =
      storeProfileRef.current?.businessTypes?.length
        ? storeProfileRef.current.businessTypes
        : currentExistingSettings.businessTypes;
    const preservedPrimaryType =
      storeProfileRef.current?.businessType ||
      currentExistingSettings.businessType ||
      preservedTypes?.[0];
    const preservedCustomLines =
      storeProfileRef.current?.customBusinessLines ??
      currentExistingSettings.customBusinessLines;

    const saveRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      {
        ...(cleanName ? { storeName: cleanName } : {}),
        ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
        ...(preservedTill
          ? {
              paybillTillNumber: preservedTill,
              tillNumber: preservedTill,
              mpesaTill: preservedTill,
            }
          : {}),
        ...(preservedPrimaryType ? { businessType: preservedPrimaryType } : {}),
        ...(preservedTypes?.length ? { businessTypes: preservedTypes } : {}),
        ...(preservedCustomLines ? { customBusinessLines: preservedCustomLines } : {}),
        whatsappPhone: payload.onlineStoreSettings.whatsappPhone || '',
        location: payload.locationPin.address || '',
        address: payload.locationPin.address || '',
        city: payload.locationPin.city || '',
        country: payload.locationPin.country || 'Kenya',
        landmarkNote: payload.locationPin.landmarkNote || '',
        latitude: payload.locationPin.latitude ?? null,
        longitude: payload.locationPin.longitude ?? null,
        googleMapsUrl: payload.locationPin.googleMapsUrl || '',
        isSupplier: payload.isSupplier,
        supplierOrderingEnabled: payload.supplierOrderingEnabled,
        supplierMinOrderAmount: payload.supplierMinOrderAmount,
        supplierOrderNote: payload.supplierOrderNote || '',
        notificationPreferences: payload.notificationPreferences,
        onlineStoreSettings: payload.onlineStoreSettings,
        ...(payload.backupEmail ? { backupEmail: payload.backupEmail } : {}),
        ...(typeof payload.emailAutoBackupEnabled === 'boolean'
          ? { emailAutoBackupEnabled: payload.emailAutoBackupEnabled }
          : {}),
      },
      { allowClearKeys }
    );

    if (saveRes.quotaExceeded) {
      setBackupBanner({
        type: 'error',
        message: 'Browser storage is near capacity — settings synced to Cloud/IndexedDB, please clean temporary caches in Store Settings.',
      });
    }

    const curControls = loadShopProtectionSettings(targetStoreScope);
    const nextControls = saveShopProtectionSettingsLocal(
      {
        ...curControls,
        alertOnSaleEditDelete: Boolean(payload.notificationPreferences.alertOnSaleEditDelete),
        alertOnAnySale: Boolean(payload.notificationPreferences.alertOnAnySale),
        enable9PmDailySummary: Boolean(payload.notificationPreferences.enable9PmDailySummary),
      },
      targetStoreScope
    );

    setStores((prev) =>
      prev.map((s, idx) =>
        s.id === activeStoreId ||
        s.id === targetCloudStoreId ||
        s.id === 'store-main' ||
        (idx === 0 && s.isMainBranch)
          ? {
              ...s,
              ...(cleanName ? { name: cleanName } : {}),
              ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
              address: payload.locationPin.address,
              city: payload.locationPin.city,
              country: payload.locationPin.country || s.country,
              landmarkNote: payload.locationPin.landmarkNote,
              latitude: payload.locationPin.latitude ?? null,
              longitude: payload.locationPin.longitude ?? null,
              googleMapsUrl: payload.locationPin.googleMapsUrl,
              whatsappPhone: payload.onlineStoreSettings.whatsappPhone || cleanPhone || s.whatsappPhone,
            }
          : s
      )
    );

    if (payload.backupEmail || typeof payload.emailAutoBackupEnabled === 'boolean') {
      await handleConfirmBackupEmail(payload.backupEmail || '', payload.emailAutoBackupEnabled).catch(
        () => {}
      );
    }

    const profilePatch: Partial<StoreSubscriptionProfile> = {
      ...(cleanName ? { storeName: cleanName } : {}),
      ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
      ...(preservedTill
        ? {
            mpesaShortcode: preservedTill,
            tillNumber: preservedTill,
            mpesaTill: preservedTill,
          }
        : {}),
      ...(preservedPrimaryType ? { businessType: preservedPrimaryType } : {}),
      ...(preservedTypes?.length ? { businessTypes: preservedTypes } : {}),
      ...(preservedCustomLines ? { customBusinessLines: preservedCustomLines } : {}),
      branchCity: payload.locationPin.city || undefined,
      branchAddress: payload.locationPin.address || undefined,
      location: payload.locationPin.address || undefined,
      address: payload.locationPin.address || undefined,
      locationPin: payload.locationPin,
      isSupplier: payload.isSupplier,
      supplierOrderingEnabled: payload.supplierOrderingEnabled,
      supplierMinOrderAmount: payload.supplierMinOrderAmount,
      supplierOrderNote: payload.supplierOrderNote,
      notificationPreferences: payload.notificationPreferences,
      onlineStoreSettings: payload.onlineStoreSettings,
      ...(payload.backupEmail
        ? { backupEmail: payload.backupEmail, backupEmailConfirmed: true }
        : {}),
      ...(typeof payload.emailAutoBackupEnabled === 'boolean'
        ? { emailAutoBackupEnabled: payload.emailAutoBackupEnabled }
        : {}),
      storeSettings: saveRes.settings,
    };

    setStoreProfile((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...profilePatch, updatedAt: new Date().toISOString() };
      safeSetJSON('rofani_pos_store_profile', updated);
      void saveToIDB(`rofani_idb_store_profile_${targetCloudStoreId}`, updated);
      return updated;
    });
    setGroupBranches((prev) =>
      prev.map((b) =>
        b.id === targetCloudStoreId
          ? { ...b, ...profilePatch, updatedAt: new Date().toISOString() }
          : b
      )
    );

    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__'
    ) {
      addPendingSyncItem({
        type: 'store_profile',
        storeId: targetCloudStoreId,
        description: 'Company Settings & Profile',
        data: {
          id: targetCloudStoreId,
          storeId: targetCloudStoreId,
          updates: profilePatch,
        },
      });
      addPendingSyncItem({
        type: 'store_settings',
        storeId: targetCloudStoreId,
        description: 'Shop Protection Controls',
        data: {
          id: 'shop_controls',
          collection: 'settings',
          settingId: 'shop_controls',
          payload: nextControls,
        },
      });
    }
  };

  const handleDeleteThisShop = async (targetStoreId: string) => {
    if (!isShopOwner) {
      throw new Error('Only the Shop Owner can permanently delete this store.');
    }
    if (isClientDemoMode) {
      throw new Error('Cannot delete a shop while Client Demo mode is active. Exit Demo first.');
    }

    const cloudTargetId = (
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      targetStoreId ||
      ''
    ).trim();

    if (
      !cloudTargetId ||
      cloudTargetId === UNAUTHENTICATED_SCOPE_ID ||
      cloudTargetId === CLIENT_DEMO_STORE_ID ||
      cloudTargetId.startsWith(`${CLIENT_DEMO_STORE_ID}_br_`)
    ) {
      throw new Error('No active isolated store found to delete.');
    }

    if (isAuthorizedCloudUser(firebaseUser) && getIsOnline()) {
      await deleteIsolatedStoreFromCloud(cloudTargetId, {
        referralCode: storeProfile?.referralCode,
      });
    }

    clearLocalDataForStoreScope(cloudTargetId);
    if (targetStoreId && targetStoreId !== cloudTargetId) {
      clearLocalDataForStoreScope(targetStoreId);
    }

    if (firebaseUser?.uid) {
      setMappedStoreIdForUid(firebaseUser.uid, null);
    }

    safeSetJSON('rofani_pos_store_profile', undefined);
    safeSetJSON(CACHED_CLOUD_SESSION_KEY, undefined);
    setCachedCloudSession(null);
    setStoreProfile(null);
    setGroupBranches([]);
    setActiveBranchCloudStoreId(null);
    setActiveBranchStoreIdState(null);
    setAllowOfflineOwnerMode(false);
    setIsClientDemoMode(false);
    setAuthRedirectError(null);
    await clearAllCachedAuthFlags();
    prevTenantScopeRef.current = UNAUTHENTICATED_SCOPE_ID;
    reloadAppStateForTenantScope(UNAUTHENTICATED_SCOPE_ID, false);
    await signOutFromCloud().catch(() => {});
  };

  const handleSaveBusinessCard = async (nextCard: DigitalBusinessCard) => {
    safeSetJSON(BUSINESS_CARD_STORAGE_KEY, nextCard);
    setStoreProfile((prev) => {
      const updated = prev ? { ...prev, businessCard: nextCard } : prev;
      if (updated) {
        safeSetJSON('rofani_pos_store_profile', updated);
      }
      return updated;
    });
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    if (!isClientDemoMode && targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      await updateStoreProfileDetails(targetCloudStoreId, { businessCard: nextCard });
    }
  };

  const handleSelectPreferredLabelSize = (formatId: string) => {
    if (!formatId) return;
    safeSetJSON('retail_pos_print_format_id', formatId);
    setStoreProfile((prev) => {
      const updated = prev ? { ...prev, preferredLabelSizeId: formatId } : prev;
      if (updated) {
        safeSetJSON('rofani_pos_store_profile', updated);
      }
      return updated;
    });
    const targetCloudStoreId = effectiveCloudStoreId || getActiveTenantStoreId();
    if (!isClientDemoMode && targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      updateStoreProfileDetails(targetCloudStoreId, { preferredLabelSizeId: formatId }).catch(() => {});
    }
  };

  const handleConfirmBackupEmail = async (
    nextEmail: string,
    autoBackupEnabled?: boolean,
    scheduledTime?: string
  ) => {
    const cleanEmail = (nextEmail || '').trim();
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    if (!hasValidEmail && typeof autoBackupEnabled !== 'boolean' && !scheduledTime) return;

    if (hasValidEmail) {
      safeSetJSON('rofani_pos_backup_email', cleanEmail);
    }
    const cleanScheduleTime = (scheduledTime || '').trim() || '21:00 EAT';
    saveBackupSettings({
      ...(hasValidEmail ? { recipientEmail: cleanEmail, recipientEmailConfirmed: true } : {}),
      ...(typeof autoBackupEnabled === 'boolean' ? { enabled: autoBackupEnabled } : {}),
    });
    setBackupBanner((prev) => (prev?.type === 'info' ? null : prev));

    const targetCloudStoreId = effectiveCloudStoreId || activeCloudStoreId || getActiveTenantStoreId();
    const saveRes = saveUnifiedStoreSettingsLocal(targetCloudStoreId, {
      ...(hasValidEmail ? { backupEmail: cleanEmail } : {}),
      ...(typeof autoBackupEnabled === 'boolean' ? { emailAutoBackupEnabled: autoBackupEnabled } : {}),
      ...(typeof autoBackupEnabled === 'boolean' || scheduledTime
        ? { backupScheduleTime: cleanScheduleTime }
        : {}),
    });

    const profilePatch: Partial<StoreSubscriptionProfile> = {
      ...(hasValidEmail ? { backupEmail: cleanEmail, backupEmailConfirmed: true } : {}),
      ...(typeof autoBackupEnabled === 'boolean' ? { emailAutoBackupEnabled: autoBackupEnabled } : {}),
      ...(typeof autoBackupEnabled === 'boolean' || scheduledTime
        ? { backupScheduleTime: cleanScheduleTime }
        : {}),
      storeSettings: saveRes.settings,
    };

    setStoreProfile((prev) => {
      const updated = prev ? { ...prev, ...profilePatch } : prev;
      if (updated) {
        safeSetJSON('rofani_pos_store_profile', updated);
      }
      return updated;
    });
    if (
      !isClientDemoMode &&
      targetCloudStoreId &&
      targetCloudStoreId !== '__unauthenticated__' &&
      isAuthorizedCloudUser(firebaseUser)
    ) {
      await updateStoreProfileDetails(targetCloudStoreId, profilePatch);
    }
  };

  const handleDismissBackupBanner = () => {
    const dateStr = new Date().toISOString().split('T')[0];
    setBackupBanner(null);
    safeSetJSON('rofani_pos_dismissed_backup_banner_date', dateStr);
    dismissBackupBannerForDate(dateStr);
    setStoreProfile((prev) => {
      const updated = prev ? { ...prev, dismissedBackupBannerDate: dateStr } : prev;
      if (updated) {
        safeSetJSON('rofani_pos_store_profile', updated);
      }
      return updated;
    });
    const targetCloudStoreId = activeCloudStoreId || getActiveTenantStoreId();
    if (targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      updateStoreProfileDetails(targetCloudStoreId, { dismissedBackupBannerDate: dateStr }).catch(() => {});
    }
  };

  const handleUpdateStore = (updatedStore: StoreLocation) => {
    const cleanName = isLegacyRofaniStoreBrand(updatedStore.name) ? 'Rofani POS' : updatedStore.name.trim();
    const normalizedStore = { ...updatedStore, name: cleanName };
    setStores((prev) => prev.map((s) => (s.id === normalizedStore.id ? normalizedStore : s)));
    if (normalizedStore.id === 'store-main' || normalizedStore.isMainBranch || normalizedStore.id === activeStoreId) {
      safeSetJSON('retail_pos_store_name', cleanName);
      safeSetJSON('rofani_settings_shop_name', cleanName);
      setStoreProfile((prev) => (prev ? { ...prev, storeName: cleanName } : prev));
      const targetCloudStoreId = activeCloudStoreId || getActiveTenantStoreId();
      if (targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
        updateStoreProfileDetails(targetCloudStoreId, { storeName: cleanName }).catch(() => {});
      }
    }
  };

  const handleDeleteStore = (storeId: string) => {
    setStores((prev) => {
      const remaining = prev.filter((s) => s.id !== storeId);
      if (remaining.length === 0) return prev;
      if (activeStoreId === storeId) {
        setActiveStoreId(remaining[0].id);
      }
      const hasMain = remaining.some((s) => s.isMainBranch);
      if (!hasMain && remaining[0]) {
        remaining[0] = { ...remaining[0], isMainBranch: true };
      }
      return remaining;
    });
  };

  const handleResetDemoStores = () => {
    setStores(INITIAL_STORES);
    setActiveStoreId(INITIAL_STORES[0].id);
  };

  const handlePlaceOnlineOrder = (newOrderData: Omit<OnlineOrder, 'id' | 'createdAt' | 'orderNumber'>) => {
    const orderNum = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: OnlineOrder = {
      ...newOrderData,
      id: `ord-${Date.now()}`,
      orderNumber: orderNum,
      createdAt: new Date().toISOString()
    };
    setOnlineOrders((prev) => [newOrder, ...prev]);
  };

  const handleUpdateOrderStatus = (orderId: string, status: OnlineOrder['orderStatus']) => {
    setOnlineOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          return { ...o, orderStatus: status };
        }
        return o;
      })
    );

    // If order completed, convert to POS transaction & deduct stock
    if (status === 'Completed') {
      const orderObj = onlineOrders.find((o) => o.id === orderId);
      if (orderObj) {
        // Deduct stock for each product with fresh updatedAt timestamp
        const orderNowIso = new Date().toISOString();
        setProducts((prev) =>
          prev.map((prod) => {
            const itemInOrder = orderObj.items.find((i) => i.product.id === prod.id);
            if (itemInOrder) {
              return {
                ...prod,
                stockQuantity: Math.max(0, prod.stockQuantity - itemInOrder.quantity),
                updatedAt: orderNowIso,
              };
            }
            return prod;
          })
        );

        // Append to sales transactions
        const onlineSaleTx: Transaction = {
          id: `tx-online-${Date.now()}`,
          receiptNumber: `WEB-${orderObj.orderNumber}`,
          date: new Date().toISOString(),
          customerName: orderObj.customerName,
          customerPhone: orderObj.customerPhone,
          items: orderObj.items,
          subtotal: orderObj.subtotal,
          discountTotal: orderObj.discountAmount,
          taxTotal: 0,
          grandTotal: orderObj.grandTotal,
          amountPaid: orderObj.grandTotal,
          balanceDue: 0,
          paymentStatus: 'Paid',
          payments: [
            {
              method: orderObj.paymentMethod === 'mpesa' ? 'mpesa' : orderObj.paymentMethod === 'card' ? 'credit_card' : 'cash',
              amount: orderObj.grandTotal
            }
          ],
          cashierName: 'Online Web Storefront',
          cashierId: 'sys-online',
          storeId: orderObj.storeId,
          storeName: orderObj.storeName,
          sourceType: 'Online Store'
        };

        setTransactions((prev) => [onlineSaleTx, ...prev]);
      }
    }
  };

  const handleAddOffer = (newOfferData: Omit<OfferDeal, 'id'>) => {
    const newOffer: OfferDeal = {
      ...newOfferData,
      id: `offer-${Date.now()}`,
      storeId: newOfferData.storeId || effectiveCloudStoreId || getActiveTenantStoreId(),
      updatedAt: new Date().toISOString(),
    };
    setOffers((prev) => [newOffer, ...prev]);
    if (canAutoSyncCloud()) {
      saveOfferToCloud(newOffer).catch(() => {
        addPendingSyncItem({
          type: 'offer',
          description: `Offer: ${newOffer.title}`,
          data: newOffer,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'offer',
        description: `Offer: ${newOffer.title}`,
        data: newOffer,
      });
    }
  };

  const handleToggleOffer = (offerId: string) => {
    let toggledOffer: OfferDeal | null = null;
    const nowIso = new Date().toISOString();
    setOffers((prev) =>
      prev.map((o) => {
        if (o.id === offerId) {
          toggledOffer = { ...o, active: !o.active, updatedAt: nowIso };
          return toggledOffer;
        }
        return o;
      })
    );
    setTimeout(() => {
      const target = toggledOffer || offersRef.current.find((o) => o.id === offerId);
      if (!target) return;
      if (canAutoSyncCloud()) {
        saveOfferToCloud(target).catch(() => {
          addPendingSyncItem({
            type: 'offer',
            description: `Toggle Offer: ${target.title}`,
            data: target,
          });
        });
      } else {
        addPendingSyncItem({
          type: 'offer',
          description: `Toggle Offer: ${target.title}`,
          data: target,
        });
      }
    }, 0);
  };

  const handleDeleteOffer = (offerId: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== offerId));
    if (canAutoSyncCloud()) {
      deleteOfferFromCloud(offerId).catch(() => {
        addPendingSyncItem({
          type: 'offer',
          description: `Delete Offer: ${offerId}`,
          data: { id: offerId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'offer',
        description: `Delete Offer: ${offerId}`,
        data: { id: offerId, _deleted: true },
      });
    }
  };

  const handleAddBadStockRecord = (recData: Omit<BadStockRecord, 'id'>) => {
    const nowIso = new Date().toISOString();
    const record: BadStockRecord = {
      ...recData,
      id: `bad-${Date.now()}`,
      storeId: recData.storeId || effectiveCloudStoreId || getActiveTenantStoreId(),
      updatedAt: nowIso,
    };

    setBadStockRecords((prev) => [record, ...prev]);

    const targetProduct = productsRef.current.find((p) => p.id === record.productId);
    if (targetProduct) {
      const nextQty = Math.max(0, (targetProduct.stockQuantity || 0) - (record.quantity || 0));
      const updatedProduct: Product = {
        ...targetProduct,
        stockQuantity: nextQty,
        stock: nextQty,
        updatedAt: nowIso,
      };
      setProducts((prev) => prev.map((p) => (p.id === updatedProduct.id ? updatedProduct : p)));
      if (canAutoSyncCloud()) {
        saveProductToCloud(updatedProduct).catch(() => {
          addPendingSyncItem({
            type: 'product',
            description: `Bad Stock Deduct: ${updatedProduct.name}`,
            data: updatedProduct,
          });
        });
      } else {
        addPendingSyncItem({
          type: 'product',
          description: `Bad Stock Deduct: ${updatedProduct.name}`,
          data: updatedProduct,
        });
      }
      const beforeBadQty = Number(targetProduct.stockQuantity ?? targetProduct.stock ?? 0);
      const cleanBadNote = String(record.notes || record.reason || '').trim();
      handleRecordStockLog({
        id: `sl-bad-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        storeId: record.storeId || effectiveCloudStoreId || getActiveTenantStoreId(),
        timestamp: nowIso,
        workerId: currentUser.id,
        workerName: currentUser.name,
        itemId: targetProduct.id,
        itemName: targetProduct.name,
        action: 'Adjustment',
        previousQty: beforeBadQty,
        newQty: nextQty,
        difference: nextQty - beforeBadQty,
        note: cleanBadNote.length >= 3 ? `Bad Stock: ${cleanBadNote}` : 'Bad / damaged stock write-off',
      });
    }

    if (canAutoSyncCloud()) {
      saveBadStockRecordToCloud(record).catch(() => {
        addPendingSyncItem({
          type: 'bad_stock',
          description: `Bad Stock: ${record.productName} (-${record.quantity})`,
          data: record,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'bad_stock',
        description: `Bad Stock: ${record.productName} (-${record.quantity})`,
        data: record,
      });
    }
  };

  const handleDeleteBadStockRecord = (recordId: string) => {
    setBadStockRecords((prev) => prev.filter((r) => r.id !== recordId));
    if (canAutoSyncCloud()) {
      deleteBadStockRecordFromCloud(recordId).catch(() => {
        addPendingSyncItem({
          type: 'bad_stock',
          description: `Delete Bad Stock: ${recordId}`,
          data: { id: recordId, _deleted: true },
        });
      });
    } else {
      addPendingSyncItem({
        type: 'bad_stock',
        description: `Delete Bad Stock: ${recordId}`,
        data: { id: recordId, _deleted: true },
      });
    }
  };

  const handleTransferStock = (
    transferData: Omit<StockTransferRecord, 'id' | 'createdAt' | 'transferNumber'>
  ) => {
    const trfNum = `TRF-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newRecord: StockTransferRecord = {
      ...transferData,
      id: `trf-${Date.now()}`,
      transferNumber: trfNum,
      createdAt: new Date().toISOString()
    };

    setStockTransfers((prev) => [newRecord, ...prev]);

    // If marked as Completed immediately, adjust stock
    if (newRecord.status === 'Completed') {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id === newRecord.productId) {
            const currentStoreStock = p.storeStock || {};
            const sourceQty = currentStoreStock[newRecord.sourceStoreId] ?? p.stockQuantity;
            const targetQty = currentStoreStock[newRecord.targetStoreId] ?? 0;

            return {
              ...p,
              storeStock: {
                ...currentStoreStock,
                [newRecord.sourceStoreId]: Math.max(0, sourceQty - newRecord.quantity),
                [newRecord.targetStoreId]: targetQty + newRecord.quantity
              }
            };
          }
          return p;
        })
      );
    }
  };

  const handleUpdateTransferStatus = (transferId: string, status: StockTransferRecord['status']) => {
    setStockTransfers((prev) =>
      prev.map((trf) => {
        if (trf.id === transferId) {
          // If status changes to Completed, update store stock
          if (status === 'Completed' && trf.status !== 'Completed') {
            setProducts((prevProd) =>
              prevProd.map((p) => {
                if (p.id === trf.productId) {
                  const currentStoreStock = p.storeStock || {};
                  const sourceQty = currentStoreStock[trf.sourceStoreId] ?? p.stockQuantity;
                  const targetQty = currentStoreStock[trf.targetStoreId] ?? 0;

                  return {
                    ...p,
                    storeStock: {
                      ...currentStoreStock,
                      [trf.sourceStoreId]: Math.max(0, sourceQty - trf.quantity),
                      [trf.targetStoreId]: targetQty + trf.quantity
                    }
                  };
                }
                return p;
              })
            );
          }
          return { ...trf, status };
        }
        return trf;
      })
    );
  };

  const handleSwitchToBlankRofaniPos = async (options?: {
    alsoClearSalesAndExpenses?: boolean;
  }) => {
    const scope = getActiveTenantStoreId();
    const targetCloudStoreId =
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || '' : '');

    // 1. Persist blank-mode guards so Rofani Electronics sample/legacy catalog never re-seeds
    safeSetJSON('rofani_pos_blank_mode', true);
    if (firebaseUser?.uid) {
      try {
        localStorage.setItem(`rofani_pos_migrated_uid_${firebaseUser.uid}`, '1');
      } catch {}
    }

    // 2. Collect all local & cloud product IDs to permanently purge inventory
    const localIds = (productsRef.current || []).map((p) => p.id).filter(Boolean);
    let cloudIds: string[] = [];
    if (targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser) && canAttemptCloudRead()) {
      try {
        const remoteProds = await fetchProductsFromCloud(targetCloudStoreId, { forceRefresh: false });
        cloudIds = remoteProds.map((p) => p.id).filter(Boolean);
      } catch {}
    }
    const allProductIds = Array.from(new Set([...localIds, ...cloudIds]));

    if (allProductIds.length > 0) {
      markProductsDeletedLocally(allProductIds);
      allProductIds.forEach((pid) => {
        clearPendingSyncItemsForRecord('product', pid);
        deleteProductImageFromIndexedDB(pid);
      });
    }

    // 3. Clear local & IndexedDB product catalog immediately
    productsRef.current = [];
    setProducts([]);
    safeSetJSON('retail_pos_products', []);
    saveToIDB(resolveTenantStorageKey('retail_pos_products', scope), []).catch(() => {});

    // 4. Delete cloud products if signed in and online
    if (allProductIds.length > 0 && targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      if (canAutoSyncCloud()) {
        try {
          await batchDeleteProductsFromCloud(allProductIds, targetCloudStoreId);
        } catch {
          allProductIds.forEach((pid) => {
            addPendingSyncItem({
              type: 'product',
              description: `Clear Inventory Item: ${pid}`,
              data: { id: pid, _deleted: true },
            });
          });
        }
      } else {
        allProductIds.forEach((pid) => {
          addPendingSyncItem({
            type: 'product',
            description: `Clear Inventory Item: ${pid}`,
            data: { id: pid, _deleted: true },
          });
        });
      }
    }

    // 5. Clear custom shop name everywhere so header & receipts show pure Rofani POS
    const cleanMainStore: StoreLocation = {
      id: 'store-main',
      name: 'Rofani POS',
      code: 'MAIN-01',
      city: '',
      address: '',
      phone: storeProfile?.phone || '',
      isMainBranch: true,
      active: true,
    };
    setStores([cleanMainStore]);
    setActiveStoreId('store-main');
    safeSetJSON('retail_pos_stores', [cleanMainStore]);
    safeSetJSON('retail_pos_active_store_id', 'store-main');
    const cleanResetRes = saveUnifiedStoreSettingsLocal(
      targetCloudStoreId,
      { storeName: 'Rofani POS' },
      { allowClearKeys: ['storeName'] }
    );

    setStoreProfile((prev) =>
      prev
        ? {
            ...prev,
            storeName: 'Rofani POS',
            skipLegacySeed: true,
            storeSettings: cleanResetRes.settings,
          }
        : prev
    );
    if (targetCloudStoreId && targetCloudStoreId !== '__unauthenticated__' && isAuthorizedCloudUser(firebaseUser)) {
      await updateStoreProfileDetails(targetCloudStoreId, {
        storeName: 'Rofani POS',
        skipLegacySeed: true,
        storeSettings: cleanResetRes.settings,
      }).catch(() => {});
    }

    // 6. Optional full register wipe (sales & expenses)
    if (options?.alsoClearSalesAndExpenses) {
      transactionsRef.current = [];
      setTransactions([]);
      expensesRef.current = [];
      setExpenses([]);
      setCashTransactions([]);
      setRestockRecords([]);
      setPurchaseOrdersState([]);
      setPurchaseReturnsState([]);
      setOnlineOrders([]);
      setStockTransfers([]);
    }

    const log = buildSensitiveActionLog({
      actionType: 'DELETE_PRODUCT',
      actionTitle: 'Switched to Clean Rofani POS (No Shop Name & 0 Inventory)',
      user: currentUser,
      authorizingRole: currentUser.role || 'Admin',
      details: {
        summary: `Cleared ${allProductIds.length} inventory item(s) and reset store branding to clean Rofani POS${
          options?.alsoClearSalesAndExpenses ? ' (also cleared sales & expense logs)' : ''
        }.`,
      },
      severity: 'critical',
    });
    handleRecordAuditLog(log);
  };

  const handleZeroTransactionsAndResetStock = async () => {
    const scope = getActiveTenantStoreId();
    const isDemoScope = isClientDemoScope(scope);
    const targetCloudStoreId =
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || '' : '');
    const scopesToClean = Array.from(
      new Set(
        [scope, !isDemoScope ? targetCloudStoreId : ''].filter(
          (s): s is string => Boolean(s) && s !== UNAUTHENTICATED_SCOPE_ID
        )
      )
    );
    if (scopesToClean.length === 0 && scope) {
      scopesToClean.push(scope);
    }
    const nowIso = new Date().toISOString();
    const zeroResetTs = Date.now();
    const idbWrites: Promise<any>[] = [];

    // 1. Mark store as demo-seed-disabled & record zero-reset timestamp so sleep/refresh never re-seeds or pulls pre-reset snapshots
    safeSetJSON('rofani_pos_zero_reset_at', zeroResetTs);
    safeSetJSON('rofani_pos_demo_seeded_disabled', true);
    scopesToClean.forEach((s) => {
      try {
        localStorage.setItem(resolveTenantStorageKey('rofani_pos_zero_reset_at', s), JSON.stringify(zeroResetTs));
        localStorage.setItem(resolveTenantStorageKey('rofani_pos_demo_seeded_disabled', s), JSON.stringify(true));
      } catch {}
    });
    if (firebaseUser?.uid) {
      try {
        localStorage.setItem(`rofani_pos_migrated_uid_${firebaseUser.uid}`, '1');
      } catch {}
    }

    const purgeArrayKey = (baseKey: string) => {
      safeSetJSON(baseKey, []);
      scopesToClean.forEach((s) => {
        const scopedKey = resolveTenantStorageKey(baseKey, s);
        try {
          localStorage.setItem(scopedKey, '[]');
        } catch {}
        idbWrites.push(saveToIDB(scopedKey, []).catch(() => {}));
      });
      if (isOwnerAccount || scope === OWNER_PRIMARY_STORE_ID) {
        try {
          localStorage.removeItem(baseKey);
        } catch {}
        idbWrites.push(removeFromIDB(baseKey).catch(() => {}));
      }
    };

    const purgeArchiveKey = (baseKey: string) => {
      safeRemove(baseKey);
      scopesToClean.forEach((s) => {
        const scopedKey = resolveTenantStorageKey(baseKey, s);
        idbWrites.push(removeFromIDB(scopedKey).catch(() => {}));
        try {
          localStorage.removeItem(scopedKey);
        } catch {}
      });
      try {
        localStorage.removeItem(baseKey);
      } catch {}
      idbWrites.push(removeFromIDB(baseKey).catch(() => {}));
    };

    // 2. Clear all sales, expenses, purchasing, cashflow, loans, and stock-movement ledgers
    const clearedSalesCount = transactionsRef.current.length;
    const clearedExpensesCount = expensesRef.current.length;
    const clearedOrdersCount = purchaseOrdersRef.current.length;

    transactionsRef.current = [];
    setTransactions([]);
    purgeArrayKey('retail_pos_transactions');
    purgeArrayKey('pos_store_sales');
    purgeArchiveKey('pos_store_sales_archive');
    purgeArchiveKey('rofani_kra_tot_filings');
    if (targetCloudStoreId) {
      purgeArchiveKey(`rofani_kra_tot_filings_${targetCloudStoreId}`);
    }

    expensesRef.current = [];
    setExpenses([]);
    purgeArrayKey('retail_pos_expenses');

    purchaseOrdersRef.current = [];
    setPurchaseOrders([]);
    purgeArrayKey('retail_pos_purchase_orders');

    purchaseReturnsRef.current = [];
    setPurchaseReturns([]);
    purgeArrayKey('retail_pos_purchase_returns');

    setRestockRecords([]);
    purgeArrayKey('retail_pos_restock_records');

    stockAuditsRef.current = [];
    setStockAudits([]);
    purgeArrayKey('retail_pos_stock_audits');

    badStockRecordsRef.current = [];
    setBadStockRecords([]);
    purgeArrayKey('retail_pos_bad_stock');

    cashTransactionsRef.current = [];
    setCashTransactions([]);
    purgeArrayKey('retail_pos_cash_transactions');

    setFinancingFacilities([]);
    purgeArrayKey('retail_pos_financing_facilities');

    setWorkerLoans([]);
    purgeArrayKey('retail_pos_worker_loans');

    setCommissionPayouts([]);
    purgeArrayKey('retail_pos_commission_payouts');

    setSalaryPayouts([]);
    purgeArrayKey('retail_pos_salary_payouts');

    setCustomerDeposits([]);
    purgeArrayKey('retail_pos_customer_deposits');

    setCustomerReturns([]);
    purgeArrayKey('retail_pos_customer_returns');

    setOnlineOrders([]);
    purgeArrayKey('retail_pos_online_orders');

    setStockTransfers([]);
    purgeArrayKey('retail_pos_stock_transfers');

    setScanLogs([]);
    purgeArrayKey('retail_pos_barcode_scan_logs');

    // 3. Reset Physical Cash Denomination Counter to 0 across all notes/coins
    safeSetJSON('retail_pos_denom_counts', {
      1000: 0,
      500: 0,
      200: 0,
      100: 0,
      50: 0,
      40: 0,
      20: 0,
      10: 0,
      5: 0,
      1: 0,
    });
    safeSetJSON('retail_pos_denom_notes', '');
    safeSetJSON('retail_pos_denom_slip_modal', false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rofani_pos_denom_counts_reset'));
    }

    // 4. Reset stock quantities on ALL existing products to 0 while preserving names, SKUs, barcodes, prices & photos
    const zeroedProducts: Product[] = (productsRef.current || []).map((p) => {
      const zeroedStoreStock =
        p.storeStock && typeof p.storeStock === 'object'
          ? Object.fromEntries(Object.keys(p.storeStock).map((k) => [k, 0]))
          : p.storeStock;
      return {
        ...p,
        stockQuantity: 0,
        stock: 0,
        ...(zeroedStoreStock !== undefined ? { storeStock: zeroedStoreStock } : {}),
        updatedAt: nowIso,
      };
    });
    productsRef.current = zeroedProducts;
    setProducts(zeroedProducts);
    safeSetJSON('retail_pos_products', zeroedProducts);
    scopesToClean.forEach((s) => {
      const scopedKey = resolveTenantStorageKey('retail_pos_products', s);
      try {
        localStorage.removeItem(scopedKey);
      } catch {}
      idbWrites.push(saveToIDB(scopedKey, zeroedProducts).catch(() => {}));
    });

    // 5. Zero customer & supplier debt/payable balances while preserving all contact profiles
    const zeroedCustomers: Customer[] = (customersRef.current || []).map((c) => ({
      ...c,
      currentBalanceDue: 0,
      debtBalance: 0,
      depositBalance: 0,
      totalPurchases: 0,
      updatedAt: nowIso,
    }));
    customersRef.current = zeroedCustomers;
    setCustomers(zeroedCustomers);
    safeSetJSON('retail_pos_customers', zeroedCustomers);
    scopesToClean.forEach((s) => {
      const scopedKey = resolveTenantStorageKey('retail_pos_customers', s);
      try {
        localStorage.removeItem(scopedKey);
      } catch {}
      idbWrites.push(saveToIDB(scopedKey, zeroedCustomers).catch(() => {}));
    });

    const zeroedSuppliers: Supplier[] = (suppliersRef.current || []).map((s) => ({
      ...s,
      currentBalanceDue: 0,
      currentBalance: 0,
      totalSuppliedValue: 0,
      updatedAt: nowIso,
    }));
    suppliersRef.current = zeroedSuppliers;
    setSuppliers(zeroedSuppliers);
    safeSetJSON('retail_pos_suppliers', zeroedSuppliers);
    scopesToClean.forEach((s) => {
      const scopedKey = resolveTenantStorageKey('retail_pos_suppliers', s);
      try {
        localStorage.removeItem(scopedKey);
      } catch {}
      idbWrites.push(saveToIDB(scopedKey, zeroedSuppliers).catch(() => {}));
    });

    // 6. Refresh IDB & emergency recovery snapshots across all cleanable scopes so sleep/wake never reverts to pre-zero data
    const cleanSnapshot = {
      timestamp: zeroResetTs,
      productsCount: zeroedProducts.length,
      salesCount: 0,
      customersCount: zeroedCustomers.length,
      expensesCount: 0,
      products: zeroedProducts,
      sales: [],
      transactions: [],
      expenses: [],
      customers: zeroedCustomers,
      suppliers: zeroedSuppliers,
      staff: allUsersRef.current,
      allUsers: allUsersRef.current,
    };
    [
      'rofani_pos_last_snapshot',
      'rofani_pos_auto_backup',
      'rofani_pos_largest_backup',
      'rofani_pos_pre_pull_backup',
      'rofani_pos_pre_import_backup',
    ].forEach((snapKey) => {
      safeSetJSON(snapKey, cleanSnapshot);
      scopesToClean.forEach((s) => {
        const scopedSnapKey = resolveTenantStorageKey(snapKey, s);
        try {
          localStorage.removeItem(scopedSnapKey);
        } catch {}
        idbWrites.push(saveToIDB(scopedSnapKey, cleanSnapshot).catch(() => {}));
      });
      if (isOwnerAccount || scope === OWNER_PRIMARY_STORE_ID) {
        try {
          localStorage.removeItem(snapKey);
        } catch {}
        idbWrites.push(removeFromIDB(snapKey).catch(() => {}));
      }
    });

    // Mark bundled & primary channels as freshly synced/cached so sleep/wake/secondary loaders never re-pull stale cloud records
    const resetChannels = [
      'products',
      'transactions',
      'expenses',
      'customers',
      'suppliers',
      'secondary_customer_ledgers',
      'inventory_ledgers',
      'purchase_ledgers',
      'cash_transactions',
    ];
    scopesToClean.forEach((s) => {
      resetChannels.forEach((ch) => {
        markFetchedThisSession(s, ch);
        markLocalCachePresent(s, ch);
      });
      recordDeltaCursor(s, 'transactions', nowIso);
      recordDeltaCursor(s, 'expenses', nowIso);
      recordDeltaCursor(s, 'products', nowIso);
    });

    await Promise.all(idbWrites);

    // 7. Purge pending offline sync items for cleared transaction types so old entries never re-upload
    try {
      const clearedTypes = new Set([
        'sale',
        'expense',
        'restock',
        'customer_deposit',
        'customer_return',
        'stock_count_audit',
        'bad_stock',
        'purchase_order',
        'purchase_return',
        'cash_transaction',
      ]);
      getPendingSyncQueue().forEach((item) => {
        if (clearedTypes.has(item.type)) {
          removePendingSyncItem(item.id);
        }
      });
    } catch {}

    // 8. Sync cleared subcollections & zero-stock products/balances to Cloud Firestore
    const cloudErrors: string[] = [];
    setStoreProfile((prev) => (prev ? { ...prev, skipLegacySeed: true } : prev));
    if (
      !isDemoScope &&
      targetCloudStoreId &&
      targetCloudStoreId !== UNAUTHENTICATED_SCOPE_ID &&
      isAuthorizedCloudUser(firebaseUser)
    ) {
      await updateStoreProfileDetails(targetCloudStoreId, { skipLegacySeed: true }).catch(() => {});

      if (canAutoSyncCloud()) {
        const purgeRes = await clearAllTransactionAndLedgerSubcollectionsFromCloud(targetCloudStoreId).catch((err) => ({
          deletedDocsCount: 0,
          errors: [err instanceof Error ? err.message : String(err)],
        }));
        if (purgeRes.errors.length > 0) {
          cloudErrors.push(...purgeRes.errors);
        }

        if (zeroedProducts.length > 0) {
          await batchSaveProductsToCloud(zeroedProducts, undefined, targetCloudStoreId).catch((err) => {
            cloudErrors.push(`products stock=0: ${err instanceof Error ? err.message : String(err)}`);
            addPendingSyncItemsBatch(
              zeroedProducts.map((p) => ({
                type: 'product',
                description: `Reset Stock (0): ${p.name}`,
                data: p,
              }))
            );
          });
        }
        if (zeroedCustomers.length > 0) {
          await batchSaveCustomersToCloud(zeroedCustomers, undefined, targetCloudStoreId).catch((err) => {
            cloudErrors.push(`customers balance=0: ${err instanceof Error ? err.message : String(err)}`);
            addPendingSyncItemsBatch(
              zeroedCustomers.map((c) => ({
                type: 'customer',
                description: `Zero Customer Balance: ${c.name}`,
                data: c,
              }))
            );
          });
        }
        if (zeroedSuppliers.length > 0) {
          await batchSaveSuppliersToCloud(zeroedSuppliers, undefined, targetCloudStoreId).catch((err) => {
            cloudErrors.push(`suppliers balance=0: ${err instanceof Error ? err.message : String(err)}`);
            addPendingSyncItemsBatch(
              zeroedSuppliers.map((s) => ({
                type: 'supplier',
                description: `Zero Supplier Balance: ${s.name}`,
                data: s,
              }))
            );
          });
        }
      } else {
        if (zeroedProducts.length > 0) {
          addPendingSyncItemsBatch(
            zeroedProducts.map((p) => ({
              type: 'product',
              description: `Reset Stock (0): ${p.name}`,
              data: p,
            }))
          );
        }
        if (zeroedCustomers.length > 0) {
          addPendingSyncItemsBatch(
            zeroedCustomers.map((c) => ({
              type: 'customer',
              description: `Zero Customer Balance: ${c.name}`,
              data: c,
            }))
          );
        }
        if (zeroedSuppliers.length > 0) {
          addPendingSyncItemsBatch(
            zeroedSuppliers.map((s) => ({
              type: 'supplier',
              description: `Zero Supplier Balance: ${s.name}`,
              data: s,
            }))
          );
        }
      }
    }

    const log = buildSensitiveActionLog({
      actionType: 'RESET_SYSTEM_DATA',
      actionTitle: 'Zeroed Transactions, Balances & Reset Product Stock to 0',
      user: currentUser,
      authorizingRole: currentUser.role || 'Admin',
      details: {
        summary: `Cleared ${clearedSalesCount} sale(s), ${clearedExpensesCount} expense(s), ${clearedOrdersCount} PO/stock-in(s), cashflow ledger & loans, and reset stock to 0 across ${zeroedProducts.length} catalog item(s). Preserved products, customers, suppliers, staff & settings.`,
      },
      severity: 'critical',
    });
    handleRecordAuditLog(log);

    if (cloudErrors.length > 0) {
      throw new Error(`Local store cleared, but Cloud Firestore sync had an issue: ${cloudErrors[0]}`);
    }
  };

  const handleResetData = () => {
    const scope = getActiveTenantStoreId();
    const isDemoScope = isClientDemoScope(scope);
    safeSetJSON('rofani_pos_blank_mode', false);
    const targetCloudStoreId =
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      (isOwnerAccount ? firebaseUser?.uid || '' : '');
    if (!isDemoScope && targetCloudStoreId && targetCloudStoreId !== UNAUTHENTICATED_SCOPE_ID && isAuthorizedCloudUser(firebaseUser)) {
      updateStoreProfileDetails(targetCloudStoreId, { skipLegacySeed: true }).catch(() => {});
    }
    try {
      Object.keys(localStorage).forEach((k) => {
        if (doesStorageKeyBelongToScope(k, scope)) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    if (isDemoScope) {
      setProducts(INITIAL_PRODUCTS);
      setCustomers(INITIAL_CUSTOMERS);
      setSuppliers(INITIAL_SUPPLIERS);
      setExpenses(INITIAL_EXPENSES);
      setAttendanceRecords(INITIAL_ATTENDANCE);
      setTransactions(INITIAL_TRANSACTIONS);
      setCashTransactions(INITIAL_CASH_TRANSACTIONS);
      setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
      setPurchaseReturns([]);
    } else {
      const nowIso = new Date().toISOString();
      setProducts(
        INITIAL_PRODUCTS.map((p) => ({
          ...p,
          stockQuantity: 0,
          stock: 0,
          updatedAt: nowIso,
        }))
      );
      setCustomers(
        INITIAL_CUSTOMERS.map((c) => ({
          ...c,
          currentBalanceDue: 0,
          debtBalance: 0,
          depositBalance: 0,
          totalPurchases: 0,
        }))
      );
      setSuppliers(
        INITIAL_SUPPLIERS.map((s) => ({
          ...s,
          currentBalanceDue: 0,
          currentBalance: 0,
          totalSuppliedValue: 0,
        }))
      );
      setExpenses([]);
      setAttendanceRecords([]);
      setTransactions([]);
      setCashTransactions([]);
      bankAccountsRef.current = [];
      setBankAccounts([]);
      recycleBinRef.current = [];
      setRecycleBin([]);
      closedFinancialYearsRef.current = [];
      setClosedFinancialYears([]);
      setPurchaseOrders([]);
      setPurchaseReturns([]);
      setFinancingFacilities([]);
      setWorkerLoans([]);
      setCommissionPayouts([]);
    }
  };

  const handleImportData = (imported: any, options?: { mode?: 'merge' | 'replace' }) => {
    const mode = options?.mode === 'replace' ? 'replace' : 'merge';
    try {
      // Save emergency rollback snapshot before importing
      const backupBefore = {
        timestamp: Date.now(),
        products: productsRef.current,
        transactions: transactionsRef.current,
        customers: customersRef.current,
        suppliers: suppliersRef.current,
        expenses: expensesRef.current,
        attendanceRecords,
      };
      safeSetJSON('rofani_pos_pre_import_backup', backupBefore);
      saveToIDB(resolveTenantStorageKey('rofani_pos_pre_import_backup'), backupBefore).catch(() => {});
    } catch {}

    const mergeById = <T extends { id?: any }>(incoming: T[], existing: T[]): T[] => {
      if (mode === 'replace') return [...incoming];
      const merged = [...incoming];
      const seenIds = new Set(
        incoming
          .map((item) => (item && item.id !== undefined && item.id !== null ? String(item.id) : ''))
          .filter(Boolean)
      );
      existing.forEach((item) => {
        const key = item && item.id !== undefined && item.id !== null ? String(item.id) : '';
        if (!key || !seenIds.has(key)) {
          merged.push(item);
        }
      });
      return merged;
    };

    let nextProductsForCloud: Product[] = [];
    let nextSalesForCloud: Transaction[] = [];
    let nextCustomersForCloud: Customer[] = [];
    let nextSuppliersForCloud: Supplier[] = [];
    let nextExpensesForCloud: Expense[] = [];
    let nextUsersForCloud: User[] = [];

    if (Array.isArray(imported.products) && (imported.products.length > 0 || mode === 'replace')) {
      const merged = mergeById<Product>(normalizeProductsList(imported.products), productsRef.current);
      productsRef.current = merged;
      nextProductsForCloud = merged;
      setProducts(merged);
      safeSetJSON('retail_pos_products', merged);
      saveToIDB(resolveTenantStorageKey('retail_pos_products'), merged).catch(() => {});
    }

    if (Array.isArray(imported.categories) && (imported.categories.length > 0 || mode === 'replace')) {
      const mergedCategories: any[] = [...imported.categories];
      if (mode === 'merge') {
        (categories || []).forEach((c: any) => {
          const exists = mergedCategories.some(
            (m: any) =>
              (m?.id && c?.id && m.id === c.id) ||
              (m?.name && c?.name && String(m.name).toLowerCase() === String(c.name).toLowerCase())
          );
          if (!exists) mergedCategories.push(c);
        });
      }
      setCategories(mergedCategories);
      safeSetJSON('retail_pos_categories_v2', mergedCategories);
    }

    if (Array.isArray(imported.transactions) && (imported.transactions.length > 0 || mode === 'replace')) {
      const merged = mergeById<Transaction>(normalizeTransactionsList(imported.transactions), transactionsRef.current);
      merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      transactionsRef.current = merged;
      nextSalesForCloud = merged;
      setTransactions(merged);
      safeSetJSON('retail_pos_transactions', merged);
    }

    if (Array.isArray(imported.customers) && (imported.customers.length > 0 || mode === 'replace')) {
      const merged = mergeById<Customer>(imported.customers, customersRef.current);
      customersRef.current = merged;
      nextCustomersForCloud = merged;
      setCustomers(merged);
      safeSetJSON('retail_pos_customers', merged);
    }

    if (Array.isArray(imported.suppliers) && (imported.suppliers.length > 0 || mode === 'replace')) {
      const merged = mergeById<Supplier>(imported.suppliers, suppliersRef.current);
      suppliersRef.current = merged;
      nextSuppliersForCloud = merged;
      setSuppliers(merged);
      safeSetJSON('retail_pos_suppliers', merged);
    }

    if (Array.isArray(imported.expenses) && (imported.expenses.length > 0 || mode === 'replace')) {
      const merged = mergeById<Expense>(normalizeExpensesList(imported.expenses), expensesRef.current);
      expensesRef.current = merged;
      nextExpensesForCloud = merged;
      setExpenses(merged);
      safeSetJSON('retail_pos_expenses', merged);
    }

    if (Array.isArray(imported.attendanceRecords) && (imported.attendanceRecords.length > 0 || mode === 'replace')) {
      const merged = mergeById<AttendanceRecord>(imported.attendanceRecords, attendanceRecords);
      setAttendanceRecords(merged);
      safeSetJSON('retail_pos_attendance', merged);
    }

    if (Array.isArray(imported.allUsers) && imported.allUsers.length > 0) {
      const merged = mergeById<User>(normalizeUsersList(imported.allUsers), allUsersRef.current);
      allUsersRef.current = merged;
      nextUsersForCloud = merged;
      setAllUsers(merged);
      safeSetJSON('retail_pos_users', merged);
      safeSetJSON('pos_store_staff_users', merged);
    }

    let nextPurchaseOrdersForCloud: PurchaseOrder[] = [];
    let nextPurchaseReturnsForCloud: PurchaseReturnRecord[] = [];
    let nextOffersForCloud: OfferDeal[] = [];
    let nextStockAuditsForCloud: StockCountAudit[] = [];
    let nextBadStockForCloud: BadStockRecord[] = [];

    if (Array.isArray(imported.stores) && imported.stores.length > 0) {
      const merged = mergeById<StoreLocation>(imported.stores, stores);
      setStores(merged);
      safeSetJSON('retail_pos_stores', merged);
    }

    if (Array.isArray(imported.purchaseOrders) && (imported.purchaseOrders.length > 0 || mode === 'replace')) {
      const merged = mergeById<PurchaseOrder>(imported.purchaseOrders, purchaseOrdersRef.current);
      purchaseOrdersRef.current = merged;
      nextPurchaseOrdersForCloud = merged;
      setPurchaseOrders(merged);
      safeSetJSON('retail_pos_purchase_orders', merged);
    }

    if (Array.isArray(imported.purchaseReturns) && (imported.purchaseReturns.length > 0 || mode === 'replace')) {
      const merged = mergeById<PurchaseReturnRecord>(imported.purchaseReturns, purchaseReturnsRef.current);
      purchaseReturnsRef.current = merged;
      nextPurchaseReturnsForCloud = merged;
      setPurchaseReturns(merged);
      safeSetJSON('retail_pos_purchase_returns', merged);
    }

    let nextBankAccountsForCloud: BankAccount[] = [];

    if (Array.isArray(imported.cashTransactions) && (imported.cashTransactions.length > 0 || mode === 'replace')) {
      const merged = mergeById<CashTransaction>(imported.cashTransactions, cashTransactionsRef.current);
      setCashTransactions(merged);
      safeSetJSON('retail_pos_cash_transactions', merged);
    }

    if (Array.isArray(imported.bankAccounts) && (imported.bankAccounts.length > 0 || mode === 'replace')) {
      const merged = mergeById<BankAccount>(imported.bankAccounts, bankAccountsRef.current);
      bankAccountsRef.current = merged;
      nextBankAccountsForCloud = merged;
      setBankAccounts(merged);
      safeSetJSON('retail_pos_bank_accounts', merged);
      saveToIDB(resolveTenantStorageKey('retail_pos_bank_accounts'), merged).catch(() => {});
    }

    if (Array.isArray(imported.onlineOrders) && (imported.onlineOrders.length > 0 || mode === 'replace')) {
      const merged = mergeById<OnlineOrder>(imported.onlineOrders, onlineOrders);
      setOnlineOrders(merged);
      safeSetJSON('retail_pos_online_orders', merged);
    }

    if (Array.isArray(imported.offers) && (imported.offers.length > 0 || mode === 'replace')) {
      const merged = mergeById<OfferDeal>(imported.offers, offersRef.current);
      nextOffersForCloud = merged;
      setOffers(merged);
      safeSetJSON('retail_pos_offers', merged);
    }

    if (Array.isArray(imported.stockAudits) && (imported.stockAudits.length > 0 || mode === 'replace')) {
      const merged = mergeById<StockCountAudit>(imported.stockAudits, stockAuditsRef.current);
      nextStockAuditsForCloud = merged;
      setStockAudits(merged);
      safeSetJSON('retail_pos_stock_audits', merged);
    }

    if (Array.isArray(imported.badStockRecords) && (imported.badStockRecords.length > 0 || mode === 'replace')) {
      const merged = mergeById<BadStockRecord>(imported.badStockRecords, badStockRecordsRef.current);
      nextBadStockForCloud = merged;
      setBadStockRecords(merged);
      safeSetJSON('retail_pos_bad_stock', merged);
    }

    if (Array.isArray(imported.workerLoans) && (imported.workerLoans.length > 0 || mode === 'replace')) {
      const merged = mergeById<WorkerLoan>(imported.workerLoans, workerLoans);
      setWorkerLoans(merged);
      safeSetJSON('retail_pos_worker_loans', merged);
    }

    if (Array.isArray(imported.financingFacilities) && (imported.financingFacilities.length > 0 || mode === 'replace')) {
      const merged = mergeById<FinancingFacility>(imported.financingFacilities, financingFacilities);
      setFinancingFacilities(merged);
      safeSetJSON('retail_pos_financing_facilities', merged);
    }

    const restoredSettings = imported.storeInfo || imported.storeSettings;
    if (restoredSettings && typeof restoredSettings === 'object') {
      const sName = restoredSettings.storeName || restoredSettings.name;
      saveUnifiedStoreSettingsLocal(effectiveCloudStoreId || getActiveTenantStoreId(), {
        ...(sName ? { storeName: sName } : {}),
        ...(typeof restoredSettings.kraPin === 'string'
          ? { kraPin: restoredSettings.kraPin }
          : {}),
        ...(typeof restoredSettings.phone === 'string'
          ? { phone: restoredSettings.phone }
          : {}),
        ...(typeof restoredSettings.paybillTillNumber === 'string'
          ? { paybillTillNumber: restoredSettings.paybillTillNumber }
          : {}),
        ...(typeof restoredSettings.branchLocation === 'string'
          ? { branchLocation: restoredSettings.branchLocation }
          : {}),
        ...(typeof restoredSettings.backupEmail === 'string'
          ? { backupEmail: restoredSettings.backupEmail }
          : {}),
      });
      if (typeof restoredSettings.kraTaxRate === 'number') {
        safeSetJSON('retail_pos_kra_tax_rate', restoredSettings.kraTaxRate);
        safeSetJSON('rofani_settings_tot_rate', restoredSettings.kraTaxRate);
      }
      if (typeof restoredSettings.receiptFooter === 'string') {
        safeSetJSON('rofani_settings_footer', restoredSettings.receiptFooter);
      }
      if (typeof restoredSettings.enableVat === 'boolean') {
        safeSetJSON('rofani_settings_enable_vat', restoredSettings.enableVat);
      }
      if (typeof restoredSettings.pricingMode === 'string') {
        safeSetJSON('rofani_settings_pricing_mode', restoredSettings.pricingMode);
      }
      if (typeof restoredSettings.currency === 'string') {
        safeSetJSON('rofani_settings_currency', restoredSettings.currency);
      }
      if (typeof restoredSettings.taxMode === 'string') {
        safeSetJSON('rofani_settings_tax_mode', restoredSettings.taxMode);
      }
      if (
        typeof restoredSettings.mpesaShortcode === 'string' ||
        typeof restoredSettings.mpesaStoreNumber === 'string' ||
        typeof restoredSettings.mpesaShortcodeType === 'string'
      ) {
        const existingMpesa = safeGetJSON<any>('rofani_pos_mpesa_config', {});
        safeSetJSON('rofani_pos_mpesa_config', {
          ...existingMpesa,
          ...(typeof restoredSettings.mpesaShortcode === 'string'
            ? { shortcode: restoredSettings.mpesaShortcode }
            : {}),
          ...(typeof restoredSettings.mpesaStoreNumber === 'string'
            ? { storeNumber: restoredSettings.mpesaStoreNumber }
            : {}),
          ...(typeof restoredSettings.mpesaShortcodeType === 'string'
            ? { shortcodeType: restoredSettings.mpesaShortcodeType }
            : {}),
        });
      }
    }

    // Sync restored collections into active Cloud Firestore store (stores/{storeId}) when online & verified
    const activeUid =
      effectiveCloudStoreId ||
      primaryCloudStoreId ||
      (isOwnerAccount ? auth.currentUser?.uid : undefined);
    if (
      getIsOnline() &&
      isAuthorizedCloudUser(auth.currentUser) &&
      activeUid &&
      activeUid !== UNAUTHENTICATED_SCOPE_ID
    ) {
      Promise.all([
        nextProductsForCloud.length > 0
          ? batchSaveProductsToCloud(nextProductsForCloud, undefined, activeUid).catch(() => 0)
          : Promise.resolve(0),
        nextSalesForCloud.length > 0
          ? batchSaveTransactionsToCloud(nextSalesForCloud.slice(0, 200), undefined, activeUid).catch(() => 0)
          : Promise.resolve(0),
        nextCustomersForCloud.length > 0
          ? batchSaveCustomersToCloud(nextCustomersForCloud.slice(0, 200), undefined, activeUid).catch(() => 0)
          : Promise.resolve(0),
        nextSuppliersForCloud.length > 0
          ? batchSaveSuppliersToCloud(nextSuppliersForCloud, undefined, activeUid).catch(() => 0)
          : Promise.resolve(0),
        nextExpensesForCloud.length > 0
          ? batchSaveExpensesToCloud(nextExpensesForCloud.slice(0, 100), undefined, activeUid).catch(() => 0)
          : Promise.resolve(0),
        nextUsersForCloud.length > 0
          ? bulkUploadUsersToCloud(nextUsersForCloud, activeUid).catch(() => 0)
          : Promise.resolve(0),
        ...nextPurchaseOrdersForCloud.slice(0, 50).map((po) =>
          savePurchaseOrderToCloud(po, activeUid).catch(() => {})
        ),
        ...nextPurchaseReturnsForCloud.slice(0, 50).map((pr) =>
          savePurchaseReturnToCloud(pr, activeUid).catch(() => {})
        ),
        ...nextOffersForCloud.slice(0, 50).map((of) =>
          saveOfferToCloud(of, activeUid).catch(() => {})
        ),
        ...nextStockAuditsForCloud.slice(0, 30).map((sa) =>
          saveStockCountAuditToCloud(sa, activeUid).catch(() => {})
        ),
        ...nextBadStockForCloud.slice(0, 50).map((bs) =>
          saveBadStockRecordToCloud(bs, activeUid).catch(() => {})
        ),
        ...nextBankAccountsForCloud.slice(0, 50).map((ba) =>
          saveBankAccountToCloud(ba, activeUid).catch(() => {})
        ),
      ]).catch(() => {});
    }
  };

  const handleUpdateTransaction = (updatedTx: Transaction, updatedProducts: Product[]) => {
    if (!isShopOwner && !hasWorkerPermission(currentUser, 'canEditDailyEntries')) {
      blockRestrictedWorkerAction('cannot edit completed sales');
      return;
    }
    const nowIso = new Date().toISOString();
    const persistedTx: Transaction = { ...updatedTx, editedAt: nowIso, updatedAt: nowIso };
    const previousTx = transactions.find((t) => t.id === updatedTx.id);
    setTransactions((prev) => {
      const next = prev.map((t) =>
        t.id === updatedTx.id ? persistedTx : t
      );
      safeSetJSON('retail_pos_transactions', next);
      safeSetJSON('pos_store_sales', next);
      return next;
    });
    setProducts(updatedProducts);

    // Keep customer's credit balance & creditDueDate synchronized if edited
    const targetCustomerId = persistedTx.customerId || previousTx?.customerId;
    if (
      targetCustomerId &&
      targetCustomerId !== 'cust-1' &&
      targetCustomerId !== 'cust-walkin' &&
      previousTx &&
      (previousTx.balanceDue !== persistedTx.balanceDue || previousTx.dueDate !== persistedTx.dueDate || previousTx.dueTime !== persistedTx.dueTime)
    ) {
      const balanceDelta = (Number(persistedTx.balanceDue) || 0) - (Number(previousTx.balanceDue) || 0);
      setCustomers((prevCusts) => {
        const nextCusts = prevCusts.map((c) => {
          if (c.id !== targetCustomerId) return c;
          const nextBal = Math.max(0, (Number(c.currentBalanceDue) || 0) + balanceDelta);
          const nextCust: Customer = {
            ...c,
            currentBalanceDue: nextBal,
            ...(persistedTx.dueDate && persistedTx.balanceDue > 0
              ? {
                  creditDueDate: persistedTx.dueDate,
                  ...(persistedTx.dueTime ? { creditDueTime: persistedTx.dueTime } : {}),
                }
              : {}),
          };
          if (isCloudAuthReady && (effectiveCloudStoreId || (isOwnerAccount && firebaseUser?.uid))) {
            saveCustomerToCloud(nextCust).catch(() => {});
          }
          return nextCust;
        });
        safeSetJSON('retail_pos_customers', nextCusts);
        return nextCusts;
      });
    }

    if (isCloudAuthReady && (effectiveCloudStoreId || (isOwnerAccount && firebaseUser?.uid))) {
      saveTransactionToCloud(persistedTx).catch(() =>
        addPendingSyncItem({
          type: 'sale',
          description: `Edited Sale ${persistedTx.receiptNumber}`,
          data: persistedTx,
        })
      );
    }
    if (shopControls.alertOnSaleEditDelete) {
      pushActivityAlert(
        'warning',
        'Attendant Edited a Sale',
        `Receipt ${updatedTx.receiptNumber} (${formatMoney(updatedTx.grandTotal || 0, { currency: activeCurrency })}) was modified by ${currentUser.name}.`
      );
    }
  };

  const handleDeleteTransaction = (txId: string, updatedProducts: Product[]) => {
    if (!canDeleteTransactions(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot delete completed sales');
      return;
    }
    const targetTx = transactions.find((t) => t.id === txId);
    if (targetTx) {
      archiveToRecycleBin({
        recordType: 'transaction',
        recordId: txId,
        title: targetTx.receiptNumber || `Sale ${txId}`,
        subtitle: `${targetTx.customerName || 'Walk-in'} · ${targetTx.paymentMethod || 'Cash'}`,
        amount: Number(targetTx.grandTotal ?? targetTx.total ?? 0),
        payload: targetTx,
      });
    }
    setTransactions((prev) => {
      const next = prev.filter((t) => t.id !== txId);
      safeSetJSON('retail_pos_transactions', next);
      safeSetJSON('pos_store_sales', next);
      return next;
    });
    setProducts(updatedProducts);
    if (shopControls.alertOnSaleEditDelete) {
      pushActivityAlert(
        'danger',
        'Attendant Deleted a Sale',
        `Receipt ${targetTx?.receiptNumber || txId}${targetTx ? ` (${formatMoney(targetTx.grandTotal || 0, { currency: activeCurrency })})` : ''} was deleted by ${currentUser.name}.`
      );
    }
    const targetStoreForDelete = effectiveCloudStoreId || (isOwnerAccount ? firebaseUser?.uid : '');
    if (isCloudAuthReady && targetStoreForDelete) {
      deleteTransactionFromCloud(txId, targetStoreForDelete).catch((err) =>
        console.warn('Cloud delete transaction notice:', err)
      );
    }
  };

  const handleRestoreFromRecycleBin = (entry: RecycleBinEntry) => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot restore Recycle Bin entries');
      return;
    }
    const nowIso = new Date().toISOString();
    const sid = effectiveCloudStoreId || (isOwnerAccount ? firebaseUser?.uid : undefined);
    const payload = entry.payload;
    if (!payload) return;

    if (entry.recordType === 'product') {
      unmarkProductDeletedLocally(entry.recordId);
      const restoredProd: Product = {
        ...(payload as Product),
        id: entry.recordId,
        updatedAt: nowIso,
      };
      setProducts((prev) => {
        const filtered = prev.filter((p) => p.id !== restoredProd.id);
        return [restoredProd, ...filtered];
      });
      if (canAutoSyncCloud()) {
        saveProductToCloud(restoredProd, sid).catch(() =>
          addPendingSyncItem({ type: 'product', description: `Restore Product: ${restoredProd.name}`, data: restoredProd })
        );
      } else {
        addPendingSyncItem({ type: 'product', description: `Restore Product: ${restoredProd.name}`, data: restoredProd });
      }
    } else if (entry.recordType === 'transaction') {
      const restoredTx: Transaction = {
        ...(payload as Transaction),
        id: entry.recordId,
        updatedAt: nowIso,
      };
      setTransactions((prev) => {
        const next = [restoredTx, ...prev.filter((t) => t.id !== restoredTx.id)];
        next.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        safeSetJSON('retail_pos_transactions', next);
        safeSetJSON('pos_store_sales', next);
        return next;
      });
      if (canAutoSyncCloud()) {
        saveTransactionToCloud(restoredTx, sid).catch(() =>
          addPendingSyncItem({ type: 'sale', description: `Restore Sale: ${restoredTx.receiptNumber || restoredTx.id}`, data: restoredTx })
        );
      } else {
        addPendingSyncItem({ type: 'sale', description: `Restore Sale: ${restoredTx.receiptNumber || restoredTx.id}`, data: restoredTx });
      }
    } else if (entry.recordType === 'expense') {
      const restoredExp: Expense = {
        ...(payload as Expense),
        id: entry.recordId,
        updatedAt: nowIso,
      };
      setExpenses((prev) => [restoredExp, ...prev.filter((e) => e.id !== restoredExp.id)]);
      if (canAutoSyncCloud()) {
        saveExpenseToCloud(restoredExp, sid).catch(() =>
          addPendingSyncItem({ type: 'expense', description: `Restore Expense: ${restoredExp.category}`, data: restoredExp })
        );
      } else {
        addPendingSyncItem({ type: 'expense', description: `Restore Expense: ${restoredExp.category}`, data: restoredExp });
      }
    } else if (entry.recordType === 'customer') {
      const restoredCust: Customer = { ...(payload as Customer), id: entry.recordId, updatedAt: nowIso };
      setCustomers((prev) => [restoredCust, ...prev.filter((c) => c.id !== restoredCust.id)]);
      if (canAutoSyncCloud()) {
        saveCustomerToCloud(restoredCust, sid).catch(() => {});
      }
    } else if (entry.recordType === 'supplier') {
      const restoredSup: Supplier = { ...(payload as Supplier), id: entry.recordId, updatedAt: nowIso };
      setSuppliers((prev) => [restoredSup, ...prev.filter((s) => s.id !== restoredSup.id)]);
      if (canAutoSyncCloud()) {
        saveSupplierToCloud(restoredSup, sid).catch(() => {});
      }
    } else if (entry.recordType === 'purchase_order') {
      const restoredPo: PurchaseOrder = { ...(payload as PurchaseOrder), id: entry.recordId, updatedAt: nowIso };
      setPurchaseOrders((prev) => [restoredPo, ...prev.filter((po) => po.id !== restoredPo.id)]);
      if (canAutoSyncCloud()) {
        savePurchaseOrderToCloud(restoredPo, sid).catch(() => {});
      }
    }

    setRecycleBin((prev) => prev.filter((item) => item.id !== entry.id));
    if (canAutoSyncCloud()) {
      deleteRecycleBinEntryFromCloud(entry.id, sid).catch(() =>
        addPendingSyncItem({ type: 'recycle_bin', description: `Remove bin entry ${entry.title}`, data: { id: entry.id, _deleted: true } })
      );
    } else {
      addPendingSyncItem({ type: 'recycle_bin', description: `Remove bin entry ${entry.title}`, data: { id: entry.id, _deleted: true } });
    }
    setBackupBanner({
      message: `Restored "${entry.title}" back into active store records.`,
      type: 'success',
    });
  };

  const handlePermanentDeleteFromRecycleBin = (entryId: string) => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot permanently delete Recycle Bin entries');
      return;
    }
    const sid = effectiveCloudStoreId || (isOwnerAccount ? firebaseUser?.uid : undefined);
    setRecycleBin((prev) => prev.filter((item) => item.id !== entryId));
    if (canAutoSyncCloud()) {
      deleteRecycleBinEntryFromCloud(entryId, sid).catch(() =>
        addPendingSyncItem({ type: 'recycle_bin', description: `Delete bin entry ${entryId}`, data: { id: entryId, _deleted: true } })
      );
    } else {
      addPendingSyncItem({ type: 'recycle_bin', description: `Delete bin entry ${entryId}`, data: { id: entryId, _deleted: true } });
    }
  };

  const handleEmptyRecycleBin = () => {
    if (!canArchiveToRecycleBin(currentUser, isShopOwner)) {
      blockRestrictedWorkerAction('cannot empty the Recycle Bin');
      return;
    }
    const sid = effectiveCloudStoreId || (isOwnerAccount ? firebaseUser?.uid : undefined);
    const idsToDelete = recycleBinRef.current.map((e) => e.id);
    recycleBinRef.current = [];
    setRecycleBin([]);
    idsToDelete.forEach((id) => {
      if (canAutoSyncCloud()) {
        deleteRecycleBinEntryFromCloud(id, sid).catch(() =>
          addPendingSyncItem({ type: 'recycle_bin', description: `Empty bin ${id}`, data: { id, _deleted: true } })
        );
      } else {
        addPendingSyncItem({ type: 'recycle_bin', description: `Empty bin ${id}`, data: { id, _deleted: true } });
      }
    });
  };

  const handleAutoFixReconcileData = async (): Promise<{
    fixedProducts: number;
    fixedSales: number;
    fixedParties: number;
  }> => {
    const sid = effectiveCloudStoreId || (isOwnerAccount ? firebaseUser?.uid : undefined);
    const nowIso = new Date().toISOString();

    const changedProducts = buildReconciledProductFixes(productsRef.current);
    if (changedProducts.length > 0) {
      const fixMap = new Map(changedProducts.map((p) => [p.id, p]));
      setProducts((prev) => prev.map((p) => fixMap.get(p.id) || p));
      if (canAutoSyncCloud() && sid) {
        batchSaveProductsToCloud(changedProducts, undefined, sid).catch(() => {});
      }
    }

    const changedSales: Transaction[] = [];
    const nextSales = transactionsRef.current.map((tx) => {
      const gt = Math.max(0, Number(tx.grandTotal ?? tx.total ?? 0));
      const paid = Math.max(0, Number(tx.amountPaid ?? 0));
      const due = Math.max(0, Number(tx.balanceDue ?? 0));
      const hasStatusIssue = tx.paymentStatus === 'Paid' && due > 0.5;
      const hasMathIssue = due > 0 && Math.abs(paid + due - gt) > 1;
      if (!hasStatusIssue && !hasMathIssue) return tx;
      const safePaid = hasStatusIssue ? gt : Math.min(gt, paid);
      const safeDue = Math.max(0, Number((gt - safePaid).toFixed(2)));
      const fixedTx: Transaction = {
        ...tx,
        grandTotal: gt,
        amountPaid: safePaid,
        balanceDue: safeDue,
        paymentStatus: safeDue <= 0.01 ? 'Paid' : safePaid > 0 ? 'Partial' : 'Unpaid',
        updatedAt: nowIso,
      };
      changedSales.push(fixedTx);
      return fixedTx;
    });
    if (changedSales.length > 0) {
      setTransactions(nextSales);
      safeSetJSON('retail_pos_transactions', nextSales);
      safeSetJSON('pos_store_sales', nextSales);
      if (canAutoSyncCloud() && sid) {
        batchSaveTransactionsToCloud(changedSales.slice(0, 100), undefined, sid).catch(() => {});
      }
    }

    const changedCustomers: Customer[] = [];
    const nextCustomers = customersRef.current.map((c) => {
      if (Number(c.currentBalanceDue || 0) >= 0) return c;
      const fixedCust: Customer = { ...c, currentBalanceDue: 0, debtBalance: 0, updatedAt: nowIso };
      changedCustomers.push(fixedCust);
      return fixedCust;
    });
    if (changedCustomers.length > 0) {
      setCustomers(nextCustomers);
      if (canAutoSyncCloud() && sid) {
        batchSaveCustomersToCloud(changedCustomers, undefined, sid).catch(() => {});
      }
    }

    const changedSuppliers: Supplier[] = [];
    const nextSuppliers = suppliersRef.current.map((s) => {
      if (Number(s.currentBalanceDue || 0) >= 0) return s;
      const fixedSup: Supplier = { ...s, currentBalanceDue: 0, currentBalance: 0, updatedAt: nowIso };
      changedSuppliers.push(fixedSup);
      return fixedSup;
    });
    if (changedSuppliers.length > 0) {
      setSuppliers(nextSuppliers);
      if (canAutoSyncCloud() && sid) {
        batchSaveSuppliersToCloud(changedSuppliers, undefined, sid).catch(() => {});
      }
    }

    return {
      fixedProducts: changedProducts.length,
      fixedSales: changedSales.length,
      fixedParties: changedCustomers.length + changedSuppliers.length,
    };
  };

  const handleCloseFinancialYear = async (
    closure: ClosedFinancialYear,
    _options: { carryForwardBalances: boolean }
  ): Promise<void> => {
    const sid = effectiveCloudStoreId || getActiveTenantStoreId();
    const stampedClosure: ClosedFinancialYear = {
      ...closure,
      storeId: sid,
      updatedAt: new Date().toISOString(),
    };
    setClosedFinancialYears((prev) => [stampedClosure, ...prev.filter((y) => y.id !== stampedClosure.id)]);
    if (canAutoSyncCloud()) {
      await saveClosedFinancialYearToCloud(stampedClosure, sid).catch(() => {
        addPendingSyncItem({
          type: 'financial_year',
          description: `Close Financial Year: ${stampedClosure.label}`,
          data: stampedClosure,
        });
      });
    } else {
      addPendingSyncItem({
        type: 'financial_year',
        description: `Close Financial Year: ${stampedClosure.label}`,
        data: stampedClosure,
      });
    }
    const log = buildSensitiveActionLog({
      actionType: 'RESET_SYSTEM_DATA',
      actionTitle: `Closed Financial Year: ${stampedClosure.label}`,
      user: currentUser,
      authorizingRole: currentUser.role || 'Admin',
      targetId: stampedClosure.id,
      targetName: stampedClosure.label,
      details: {
        summary: `Archived financial period ${stampedClosure.periodStart} to ${stampedClosure.periodEnd}. Net Profit: ${formatMoney(stampedClosure.netProfit, { currency: activeCurrency })}, Closing Stock: ${formatMoney(stampedClosure.closingStockValue, { currency: activeCurrency })}`,
      },
      severity: 'high',
    });
    handleRecordAuditLog(log);
    setBackupBanner({
      message: `Closed & archived financial year ${stampedClosure.label}.`,
      type: 'success',
    });
  };

  const handleClearTransactions = async () => {
    const userRoles = getUserRoles(currentUser);
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'CLEAR_TRANSACTIONS');

    const performClear = async (authorizingRole: Role, reason?: string) => {
      const count = transactionsRef.current.length;
      const scope = getActiveTenantStoreId();
      const isDemoScope = isClientDemoScope(scope);
      const targetCloudStoreId =
        effectiveCloudStoreId ||
        primaryCloudStoreId ||
        (isOwnerAccount ? firebaseUser?.uid || '' : '');
      const scopesToClean = Array.from(
        new Set(
          [scope, !isDemoScope ? targetCloudStoreId : ''].filter(
            (s): s is string => Boolean(s) && s !== UNAUTHENTICATED_SCOPE_ID
          )
        )
      );
      if (scopesToClean.length === 0 && scope) {
        scopesToClean.push(scope);
      }
      const clearIso = new Date().toISOString();
      const clearTs = Date.now();
      const writes: Promise<any>[] = [];

      safeSetJSON('rofani_pos_zero_reset_at', clearTs);
      transactionsRef.current = [];
      setTransactions([]);
      safeSetJSON('retail_pos_transactions', []);
      safeSetJSON('pos_store_sales', []);
      safeRemove('pos_store_sales_archive');
      safeRemove('rofani_kra_tot_filings');
      if (targetCloudStoreId) {
        safeRemove(`rofani_kra_tot_filings_${targetCloudStoreId}`);
      }
      scopesToClean.forEach((s) => {
        try {
          localStorage.setItem(resolveTenantStorageKey('rofani_pos_zero_reset_at', s), JSON.stringify(clearTs));
          localStorage.removeItem(resolveTenantStorageKey('retail_pos_transactions', s));
          localStorage.removeItem(resolveTenantStorageKey('pos_store_sales', s));
          localStorage.removeItem(resolveTenantStorageKey('pos_store_sales_archive', s));
          localStorage.removeItem(resolveTenantStorageKey('rofani_kra_tot_filings', s));
        } catch {}
        writes.push(saveToIDB(resolveTenantStorageKey('retail_pos_transactions', s), []).catch(() => {}));
        writes.push(saveToIDB(resolveTenantStorageKey('pos_store_sales', s), []).catch(() => {}));
        writes.push(removeFromIDB(resolveTenantStorageKey('pos_store_sales_archive', s)).catch(() => {}));
        markFetchedThisSession(s, 'transactions');
        markLocalCachePresent(s, 'transactions');
        recordDeltaCursor(s, 'transactions', clearIso);
      });
      if (isOwnerAccount || scope === OWNER_PRIMARY_STORE_ID) {
        ['retail_pos_transactions', 'pos_store_sales', 'pos_store_sales_archive', 'rofani_kra_tot_filings'].forEach((k) => {
          try {
            localStorage.removeItem(k);
          } catch {}
          writes.push(removeFromIDB(k).catch(() => {}));
        });
      }

      [
        'rofani_pos_last_snapshot',
        'rofani_pos_auto_backup',
        'rofani_pos_largest_backup',
        'rofani_pos_pre_pull_backup',
        'rofani_pos_pre_import_backup',
      ].forEach((snapKey) => {
        const cleanSnap = {
          timestamp: clearTs,
          productsCount: productsRef.current.length,
          salesCount: 0,
          customersCount: customersRef.current.length,
          expensesCount: expensesRef.current.length,
          products: productsRef.current,
          sales: [],
          transactions: [],
          expenses: expensesRef.current,
          customers: customersRef.current,
          suppliers: suppliersRef.current,
          staff: allUsersRef.current,
          allUsers: allUsersRef.current,
        };
        safeSetJSON(snapKey, cleanSnap);
        scopesToClean.forEach((s) => {
          const scopedSnapKey = resolveTenantStorageKey(snapKey, s);
          try {
            localStorage.removeItem(scopedSnapKey);
          } catch {}
          writes.push(saveToIDB(scopedSnapKey, cleanSnap).catch(() => {}));
        });
      });

      try {
        getPendingSyncQueue().forEach((item) => {
          if (item.type === 'sale') removePendingSyncItem(item.id);
        });
      } catch {}

      await Promise.all(writes);

      if (
        !isDemoScope &&
        targetCloudStoreId &&
        targetCloudStoreId !== UNAUTHENTICATED_SCOPE_ID &&
        isAuthorizedCloudUser(firebaseUser) &&
        canAutoSyncCloud()
      ) {
        await clearStoreSubcollectionsFromCloud(targetCloudStoreId, ['transactions']).catch(() => {});
        await clearStoreSubcollectionsFromCloud(targetCloudStoreId, ['sales'], { ignorePermissionDenied: true }).catch(() => {});
      }

      const log = buildSensitiveActionLog({
        actionType: 'CLEAR_TRANSACTIONS',
        actionTitle: `Purged Sales History (${count} Receipts)`,
        user: currentUser,
        authorizingRole,
        details: {
          summary: `Purged ${count} sales receipts from store register history`,
        },
        reason,
        severity: 'critical',
      });
      handleRecordAuditLog(log);
    };

    if (userRoles.length > 1) {
      setRoleAuthRequest({
        actionType: 'CLEAR_TRANSACTIONS',
        actionTitle: `Purge All Sales Transactions (${transactions.length} Receipts)`,
        qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
        user: currentUser,
        diffSummary: [`Total Receipts to Purge: ${transactions.length}`],
        onConfirm: (selectedRole, reason) => {
          void performClear(selectedRole, reason);
          setRoleAuthRequest(null);
        },
        onCancel: () => setRoleAuthRequest(null),
      });
    } else {
      await performClear(userRoles[0] || 'Admin');
    }
  };

  const handleClearExpenses = async () => {
    const userRoles = getUserRoles(currentUser);
    const qualifyingRoles = getQualifyingRolesForAction(currentUser, 'CLEAR_EXPENSES');

    const performClear = async (authorizingRole: Role, reason?: string) => {
      const count = expensesRef.current.length;
      const scope = getActiveTenantStoreId();
      const isDemoScope = isClientDemoScope(scope);
      const targetCloudStoreId =
        effectiveCloudStoreId ||
        primaryCloudStoreId ||
        (isOwnerAccount ? firebaseUser?.uid || '' : '');
      const scopesToClean = Array.from(
        new Set(
          [scope, !isDemoScope ? targetCloudStoreId : ''].filter(
            (s): s is string => Boolean(s) && s !== UNAUTHENTICATED_SCOPE_ID
          )
        )
      );
      if (scopesToClean.length === 0 && scope) {
        scopesToClean.push(scope);
      }
      const clearIso = new Date().toISOString();
      const clearTs = Date.now();
      const writes: Promise<any>[] = [];

      safeSetJSON('rofani_pos_zero_reset_at', clearTs);
      expensesRef.current = [];
      setExpenses([]);
      safeSetJSON('retail_pos_expenses', []);
      scopesToClean.forEach((s) => {
        try {
          localStorage.setItem(resolveTenantStorageKey('rofani_pos_zero_reset_at', s), JSON.stringify(clearTs));
          localStorage.removeItem(resolveTenantStorageKey('retail_pos_expenses', s));
        } catch {}
        writes.push(saveToIDB(resolveTenantStorageKey('retail_pos_expenses', s), []).catch(() => {}));
        markFetchedThisSession(s, 'expenses');
        markLocalCachePresent(s, 'expenses');
        recordDeltaCursor(s, 'expenses', clearIso);
      });
      if (isOwnerAccount || scope === OWNER_PRIMARY_STORE_ID) {
        try {
          localStorage.removeItem('retail_pos_expenses');
        } catch {}
        writes.push(removeFromIDB('retail_pos_expenses').catch(() => {}));
      }

      [
        'rofani_pos_last_snapshot',
        'rofani_pos_auto_backup',
        'rofani_pos_largest_backup',
        'rofani_pos_pre_pull_backup',
        'rofani_pos_pre_import_backup',
      ].forEach((snapKey) => {
        const cleanSnap = {
          timestamp: clearTs,
          productsCount: productsRef.current.length,
          salesCount: transactionsRef.current.length,
          customersCount: customersRef.current.length,
          expensesCount: 0,
          products: productsRef.current,
          sales: transactionsRef.current,
          transactions: transactionsRef.current,
          expenses: [],
          customers: customersRef.current,
          suppliers: suppliersRef.current,
          staff: allUsersRef.current,
          allUsers: allUsersRef.current,
        };
        safeSetJSON(snapKey, cleanSnap);
        scopesToClean.forEach((s) => {
          const scopedSnapKey = resolveTenantStorageKey(snapKey, s);
          try {
            localStorage.removeItem(scopedSnapKey);
          } catch {}
          writes.push(saveToIDB(scopedSnapKey, cleanSnap).catch(() => {}));
        });
      });

      try {
        getPendingSyncQueue().forEach((item) => {
          if (item.type === 'expense') removePendingSyncItem(item.id);
        });
      } catch {}

      await Promise.all(writes);

      if (
        !isDemoScope &&
        targetCloudStoreId &&
        targetCloudStoreId !== UNAUTHENTICATED_SCOPE_ID &&
        isAuthorizedCloudUser(firebaseUser) &&
        canAutoSyncCloud()
      ) {
        await clearStoreSubcollectionsFromCloud(targetCloudStoreId, ['expenses']).catch(() => {});
      }

      const log = buildSensitiveActionLog({
        actionType: 'CLEAR_EXPENSES',
        actionTitle: `Purged All Expense History (${count} Records)`,
        user: currentUser,
        authorizingRole,
        details: {
          summary: `Purged ${count} historical store expense records and overhead schedules`,
        },
        reason,
        severity: 'critical',
      });
      handleRecordAuditLog(log);
    };

    if (userRoles.length > 1) {
      setRoleAuthRequest({
        actionType: 'CLEAR_EXPENSES',
        actionTitle: `Purge All Expense Logs (${expenses.length} Records)`,
        qualifyingRoles: qualifyingRoles.length > 0 ? qualifyingRoles : userRoles,
        user: currentUser,
        diffSummary: [`Total Records to Purge: ${expenses.length}`],
        onConfirm: (selectedRole, reason) => {
          void performClear(selectedRole, reason);
          setRoleAuthRequest(null);
        },
        onCancel: () => setRoleAuthRequest(null),
      });
    } else {
      await performClear(userRoles[0] || 'Admin');
    }
  };

  // User initials avatar helper
  const getUserInitials = (name: string) => {
    const parts = name.split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  const themeContainerClass =
    displayTheme === 'dark'
      ? 'bg-slate-950 text-slate-100'
      : displayTheme === 'contrast'
      ? 'bg-black text-amber-300'
      : 'bg-slate-50 text-slate-900';

  const fontScaleClass = fontScale === 'large' ? 'text-base' : 'text-sm';

  const SUB_PAGE_LABELS: Record<AppTab, string> = {
    pos: t('sidebar.pos'),
    inventory: t('subpage.inventory'),
    purchasing: t('subpage.purchasing'),
    stocktake: t('subpage.stocktake'),
    contacts: t('subpage.contacts'),
    cashmanagement: t('subpage.cashmanagement'),
    cashinhand: t('subpage.cashinhand'),
    bankaccounts: t('subpage.bankaccounts'),
    expenses: t('subpage.expenses'),
    attendance: t('subpage.attendance'),
    reports: t('subpage.reports'),
    mysales: 'My Sales & Receipts',
    onlinestore: t('sidebar.onlineStore'),
    onlineorders: t('sidebar.ordersDeals'),
    settings: t('subpage.settings'),
    auditlogs: t('subpage.auditlogs'),
    menu: t('menu.title'),
    about: t('subpage.about'),
  };

  // Helper function to render active tab view content
  const renderActiveTabContent = () => {
    const isTabTempUnlocked = temporarilyUnlockedTabs.has(activeTab as TabKey);
    if (
      isOwnerOnlyFinancialTab(activeTab as TabKey) &&
      !canUserAccessTab(currentUser, activeTab as TabKey, isShopOwner) &&
      !isTabTempUnlocked
    ) {
      return null;
    }

    const isTabPermitted =
      canUserAccessTab(currentUser, activeTab as TabKey, isShopOwner) ||
      isTabTempUnlocked;

    if (!isTabPermitted) {
      return (
        <AccessRestrictedView
          currentTab={activeTab as TabKey}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={masterPin}
          onBack={navigateBack}
          onNavigateToAllowedTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'inventory') setInventoryLowStockOnly(false);
          }}
          onTemporaryUnlock={(authorizedBy) => {
            setTemporarilyUnlockedTabs((prev) => new Set([...prev, activeTab as TabKey]));
          }}
          onSwitchUser={(authorizedUser) => {
            setCurrentUser(authorizedUser);
            setPinModalTargetUser(null);
            setIsTerminalLocked(false);
            setTemporarilyUnlockedTabs(new Set());
          }}
        />
      );
    }

    const hasSelfBackHeader = ['pos', 'cashmanagement', 'cashinhand', 'bankaccounts', 'reports', 'about', 'auditlogs', 'menu'].includes(activeTab);

    return (
      <>
        {!hasSelfBackHeader && (
          <div
            className={`print:hidden sticky top-0 z-20 pt-2 pb-1 bg-slate-950/85 backdrop-blur-sm ${
              deviceFormat === 'computer' ? 'px-3 sm:px-4' : ''
            }`}
          >
            <div className="mb-3 bg-slate-900/95 backdrop-blur-md border border-slate-800 px-3 py-2 rounded-xl flex items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={navigateBack}
                className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition active:scale-95"
                aria-label="Back to previous screen"
              >
                <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{t('nav.back')}</span>
              </button>
              <span className="text-xs sm:text-sm font-extrabold text-slate-100 truncate px-0.5 leading-tight">
                {SUB_PAGE_LABELS[activeTab] || 'Rofani POS'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (workspaceErrorActiveRef.current) {
                  resetTransientSubViewsAndModals({ goHome: true });
                } else {
                  setViewHistory([]);
                  activeTabRef.current = 'pos';
                  setRawActiveTab('pos');
                  setInventoryLowStockOnly(false);
                }
              }}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer shrink-0 transition active:scale-95"
              title="Close and return to Home POS"
              aria-label="Close to Home POS"
            >
              <X className="w-4 h-4" />
            </button>
            </div>
          </div>
        )}

        {salesBackfillProgress &&
          (salesBackfillProgress.phase === 'counting' ||
            salesBackfillProgress.phase === 'pulling' ||
            salesBackfillProgress.phase === 'mirroring' ||
            salesBackfillProgress.phase === 'error' ||
            (salesBackfillProgress.phase === 'done' && (salesBackfillProgress.skippedCount || 0) > 0)) && (
            <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] max-w-md w-[calc(100%-2rem)] bg-slate-900 border border-sky-500/40 text-white rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3">
              {salesBackfillProgress.phase === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (salesBackfillProgress.skippedCount || 0) > 0 && salesBackfillProgress.phase === 'done' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate">{salesBackfillProgress.message}</p>
                {salesBackfillProgress.total > 0 &&
                  salesBackfillProgress.phase !== 'error' &&
                  salesBackfillProgress.phase !== 'done' && (
                  <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((salesBackfillProgress.loaded / salesBackfillProgress.total) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              {skippedMirrorSales.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSkippedSalesModal(true)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] shrink-0 cursor-pointer transition"
                >
                  Show Skipped Sales
                </button>
              )}
              {(salesBackfillProgress.phase === 'error' || salesBackfillProgress.phase === 'done') && (
                <button
                  type="button"
                  onClick={() => setSalesBackfillProgress(null)}
                  className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
                  aria-label="Dismiss sync status"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

        {!salesBackfillProgress && skippedMirrorSales.length > 0 && isShopOwner && (
          <button
            type="button"
            onClick={() => setShowSkippedSalesModal(true)}
            className="fixed bottom-20 right-4 z-[119] px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-xl inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Show Skipped Sales ({skippedMirrorSales.length})</span>
          </button>
        )}

        {showSkippedSalesModal && (
          <div className="fixed inset-0 z-[9990] bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4">
            <div className="relative z-[9991] w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-white max-h-[90dvh] flex flex-col">
              <div className="shrink-0 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900 relative z-[20]">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-sm font-bold truncate">
                    Skipped Sales ({skippedMirrorSales.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSkippedSalesModal(false);
                    setSkippedSalesFeedback(null);
                  }}
                  className="min-w-[48px] min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer relative z-[21]"
                  aria-label="Close skipped sales modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-3">
                <p className="text-xs text-slate-400">
                  These sales failed to upload during mirroring and were skipped so the rest of your history could finish syncing. Retry them individually or strip oversized product images from the cloud copy.
                </p>

                {skippedSalesFeedback && (
                  <div className="rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-sky-300 font-semibold break-words">
                    {skippedSalesFeedback}
                  </div>
                )}

                {skippedMirrorSales.length === 0 ? (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-center text-xs text-emerald-300 font-semibold">
                    All skipped sales are cleared.
                  </div>
                ) : (
                  skippedMirrorSales.map((entry) => {
                    const localTx = transactionsRef.current.find((t) => t.id === entry.id);
                    const isRetrying = retryingSkippedSaleId === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-bold text-white break-all font-mono">
                            ID: {entry.id}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {entry.receiptNumber ? `Receipt #${entry.receiptNumber} • ` : ''}
                            {entry.date ? new Date(entry.date).toLocaleString() : 'Unknown date'}
                            {typeof entry.total === 'number' && entry.total > 0
                              ? ` • KSh ${entry.total.toLocaleString()}`
                              : ''}
                          </p>
                        </div>

                        <p className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-lg px-2.5 py-2 break-words">
                          {entry.error}
                        </p>

                        <div className="grid grid-cols-1 gap-2 pt-0.5 relative z-[10]">
                          <button
                            type="button"
                            disabled={isRetrying || !localTx}
                            onClick={async () => {
                              if (!localTx) return;
                              setRetryingSkippedSaleId(entry.id);
                              setSkippedSalesFeedback(null);
                              const res = await retrySingleSkippedSaleToCloud(
                                effectiveCloudStoreId || undefined,
                                localTx,
                                { stripImages: true }
                              );
                              setRetryingSkippedSaleId(null);
                              if (res.ok) {
                                setSkippedMirrorSales(
                                  loadSkippedMirrorSales(effectiveCloudStoreId || undefined)
                                );
                                setSkippedSalesFeedback(`Fixed & uploaded sale ${entry.id}!`);
                              } else {
                                setSkippedSalesFeedback(`Still failed (${entry.id}): ${res.error}`);
                              }
                            }}
                            className="w-full min-h-[48px] px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {isRetrying ? 'Retrying...' : 'Strip Images & Retry'}
                          </button>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  void navigator.clipboard?.writeText(entry.id);
                                  setSkippedSalesFeedback(`Copied ID: ${entry.id}`);
                                } catch {
                                  setSkippedSalesFeedback(`Sale ID: ${entry.id}`);
                                }
                              }}
                              className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Copy ID
                            </button>
                            <button
                              type="button"
                              disabled={isRetrying || !localTx}
                              onClick={async () => {
                                if (!localTx) return;
                                setRetryingSkippedSaleId(entry.id);
                                setSkippedSalesFeedback(null);
                                const res = await retrySingleSkippedSaleToCloud(
                                  effectiveCloudStoreId || undefined,
                                  localTx,
                                  { stripImages: false }
                                );
                                setRetryingSkippedSaleId(null);
                                if (res.ok) {
                                  setSkippedMirrorSales(
                                    loadSkippedMirrorSales(effectiveCloudStoreId || undefined)
                                  );
                                  setSkippedSalesFeedback(`Uploaded sale ${entry.id}!`);
                                } else {
                                  setSkippedSalesFeedback(`Still failed (${entry.id}): ${res.error}`);
                                }
                              }}
                              className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Retry Upload
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const next = removeSkippedMirrorSale(
                                effectiveCloudStoreId || undefined,
                                entry.id
                              );
                              setSkippedMirrorSales(next);
                              setSkippedSalesFeedback(`Dismissed sale ${entry.id}.`);
                            }}
                            className="w-full min-h-[48px] px-3 py-2 text-xs font-medium text-slate-400 hover:text-rose-300 underline underline-offset-4 bg-transparent cursor-pointer"
                          >
                            Dismiss this sale
                          </button>

                          {!localTx && (
                            <span className="text-[11px] text-slate-500 text-center">
                              Not found in local IndexedDB
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {skippedMirrorSales.length > 0 && (
                <div className="sticky bottom-0 z-[20] shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-slate-900 border-t border-slate-800 flex flex-col gap-1">
                  <button
                    type="button"
                    disabled={Boolean(retryingSkippedSaleId)}
                    onClick={async () => {
                      setSkippedSalesFeedback('Retrying all skipped sales...');
                      let fixed = 0;
                      let failed = 0;
                      for (const entry of [...skippedMirrorSales]) {
                        const localTx = transactionsRef.current.find((t) => t.id === entry.id);
                        if (!localTx) {
                          failed += 1;
                          continue;
                        }
                        setRetryingSkippedSaleId(entry.id);
                        const res = await retrySingleSkippedSaleToCloud(
                          effectiveCloudStoreId || undefined,
                          localTx,
                          { stripImages: true }
                        );
                        if (res.ok) fixed += 1;
                        else failed += 1;
                      }
                      setRetryingSkippedSaleId(null);
                      setSkippedMirrorSales(
                        loadSkippedMirrorSales(effectiveCloudStoreId || undefined)
                      );
                      setSkippedSalesFeedback(`Retry done: ${fixed} uploaded, ${failed} still failing.`);
                    }}
                    className="relative z-[21] w-full min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {retryingSkippedSaleId ? 'Retrying...' : 'Retry All (Strip Images)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearSkippedMirrorSales(effectiveCloudStoreId || undefined);
                      setSkippedMirrorSales([]);
                      setSkippedSalesFeedback('Cleared skipped sales list.');
                    }}
                    className="relative z-[21] w-full min-h-[48px] inline-flex items-center justify-center text-xs font-medium text-slate-400 hover:text-rose-300 underline underline-offset-4 bg-transparent cursor-pointer"
                  >
                    Clear List
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'pos' && (
        <POSView
          products={products}
          categories={categories}
          customers={customers}
          currentUser={currentUser}
          allUsers={allUsers}
          transactions={transactions}
          onCompleteSale={handleCompleteSale}
          onAddCustomer={handleAddCustomer}
          onRecordScanLog={handleRecordScanLog}
          newSaleTrigger={newSaleTrigger}
          onNewSaleStarted={() => setNewSaleTrigger(0)}
          onSaveProduct={handleSaveProduct}
          onBatchImportProducts={handleBatchImportProducts}
          suppliers={suppliers}
          onAddSupplier={handleSaveSupplier}
          onOpenCategoryManager={() => setShowCategoryManagerModal(true)}
          businessType={activeBusinessType}
          businessTypes={activeBusinessTypes}
          customBusinessLines={activeCustomBusinessLines}
          inPhoneFrame={deviceFormat === 'phone'}
          onMobileSearchActiveChange={setIsMobileSearchActive}
          onMobileCartOpenChange={setIsMobileCartOpen}
          onMobileCartSummaryChange={setMobileCartSummary}
          externalScanTrigger={externalScanTrigger}
          externalAiScanTrigger={externalAiScanTrigger}
          externalManualBarcodeRequest={externalManualBarcodeRequest}
          externalQuickDiscountRequest={externalQuickDiscountRequest}
          externalClearDiscountTrigger={externalClearDiscountTrigger}
          storeName={displayedStoreName}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          storeKraPin={storeProfile?.kraPin}
          requirePinOnStartup={requirePinOnStartup}
          masterPin={masterPin}
          expenses={expenses}
          restockRecords={restockRecords}
          onlineOrders={onlineOrders}
          purchaseOrders={purchaseOrders}
          cashTransactions={cashTransactions}
          customerReturns={customerReturns}
          bankAccounts={bankAccounts}
          onOpenCustomerProfile={handleOpenCustomerProfile}
          onSummaryCardDrillDown={(cardKey) => {
            if (
              !isShopOwnerRef.current &&
              (cardKey === 'cashInHand' ||
                cardKey === 'todaysSales' ||
                cardKey === 'todaysProfit' ||
                cardKey === 'expenses')
            ) {
              notifyOwnerAccessRequired();
              return;
            }
            const nonce = Date.now();
            if (cardKey === 'cashInHand') {
              setActiveTab('cashinhand');
            } else if (cardKey === 'toReceiveCredit') {
              setContactsNavIntent({ nonce, tab: 'customers', subView: 'directory', customerFilter: 'debt' });
              setActiveTab('contacts');
            } else if (cardKey === 'toPay') {
              setPurchasingNavIntent({ nonce, subTab: 'suppliers', showPayablesDueOnly: true });
              setActiveTab('purchasing');
            } else if (cardKey === 'todaysSales') {
              setReportsNavIntent({ nonce, reportId: 'sale_report', datePreset: 'today' });
              setActiveTab('reports');
            } else if (cardKey === 'todaysStockIn') {
              setPurchasingNavIntent({ nonce, subTab: 'purchase_bills', statusFilter: 'all', showPayablesDueOnly: false });
              setActiveTab('purchasing');
            } else if (cardKey === 'todaysProfit') {
              setReportsNavIntent({ nonce, reportId: 'profit_loss', datePreset: 'today', metricDetail: 'netprofit' });
              setActiveTab('reports');
            } else if (cardKey === 'expenses') {
              setReportsNavIntent({ nonce, reportId: 'expense_tx_report', datePreset: 'today' });
              setActiveTab('reports');
            } else if (cardKey === 'orders') {
              const pendingOnline = onlineOrders.filter(
                (o) => o.orderStatus === 'Pending' || o.orderStatus === 'Confirmed' || o.orderStatus === 'Preparing' || o.orderStatus === 'Out for Delivery / Ready'
              ).length;
              const pendingPo = purchaseOrders.filter((po) => po.status === 'Pending').length;
              if (pendingOnline > 0 && pendingPo === 0) {
                setActiveTab('onlineorders');
              } else {
                setPurchasingNavIntent({ nonce, subTab: 'pos_list', statusFilter: 'Pending', showPayablesDueOnly: false });
                setActiveTab('purchasing');
              }
            }
          }}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryView
          products={products}
          categories={categories}
          suppliers={suppliers}
          transactions={transactions}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onBatchDeleteProducts={handleBatchDeleteProducts}
          onBatchImportProducts={handleBatchImportProducts}
          onBatchUpdateProducts={handleBatchUpdateProducts}
          onMergeAndDeleteProducts={handleMergeAndDeleteProducts}
          onAddSupplier={handleSaveSupplier}
          initialShowLowStockOnly={inventoryLowStockOnly}
          onViewProductHistory={(prod) => {
            setSelectedHistoryProduct(prod);
            setShowHistoryModal(true);
          }}
          onOpenStoreManagerModal={() => setShowStoreManagerModal(true)}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={masterPin}
          scanLogs={scanLogs}
          onRecordScanLog={handleRecordScanLog}
          onClearScanLogs={handleClearScanLogs}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          onOpenAiAssistantWithPrompt={(_prompt) => {
            setShowAiAssistantModal(true);
          }}
          restockRecords={restockRecords}
          onAddRestock={handleAddRestockRecord}
          onAdjustStockQuantity={handleSingleProductStockAdjust}
          onOpenItemAuditMiniPage={(prod) => {
            setAuditUrlProduct(prod);
            try {
              const url = new URL(window.location.href);
              url.searchParams.set('itemAudit', prod.id);
              window.history.pushState({}, '', url.toString());
            } catch {}
          }}
          onOpenCategoryManager={() => setShowCategoryManagerModal(true)}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          businessType={activeBusinessType}
          businessTypes={activeBusinessTypes}
          customBusinessLines={activeCustomBusinessLines}
          offers={offers}
          onAddOffer={handleAddOffer}
          onToggleOffer={handleToggleOffer}
          onDeleteOffer={handleDeleteOffer}
          stockAudits={stockAudits}
          stockAuditLogs={stockAuditLogs}
          onRecordStockAuditLog={handleRecordStockAuditLog}
          stockLogs={stockLogs}
          onRecordStockLog={handleRecordStockLog}
          onApplyStockAdjustment={handleApplyStockAdjustment}
          badStockRecords={badStockRecords}
          onAddBadStock={handleAddBadStockRecord}
          onDeleteBadStock={handleDeleteBadStockRecord}
          purchaseOrders={purchaseOrders}
          customerReturns={customerReturns}
          purchaseReturns={purchaseReturns}
          navIntent={inventoryNavIntent}
          onOpenQrGenerator={() => setShowPrintBarcodesModal(true)}
        />
      )}

      {activeTab === 'purchasing' && (
        <PurchasingView
          purchaseOrders={purchaseOrders}
          setPurchaseOrders={setPurchaseOrders}
          purchaseReturns={purchaseReturns}
          cashTransactions={cashTransactions}
          suppliers={suppliers}
          setSuppliers={setSuppliers}
          products={products}
          setProducts={setProducts}
          categories={categories}
          businessType={activeBusinessType}
          businessTypes={activeBusinessTypes}
          customBusinessLines={activeCustomBusinessLines}
          currentUser={currentUser}
          activeStoreId={resolvedSettingsStoreId}
          onSavePurchaseOrder={handleSavePurchaseOrder}
          onDeletePurchaseOrder={handleDeletePurchaseOrder}
          onProcessPurchaseReturn={handleProcessPurchaseReturn}
          onDeletePurchaseReturn={handleDeletePurchaseReturn}
          onRecordSupplierPayment={handleRecordSupplierPayment}
          onSaveProduct={handleSaveProduct}
          onSaveSupplier={handleSaveSupplier}
          onOpenCategoryManager={() => setShowCategoryManagerModal(true)}
          bankAccounts={bankAccounts}
          navIntent={purchasingNavIntent}
          isQuotaExceeded={isCloudQuotaExceeded}
          isOffline={!isNetworkOnlineForListeners}
          isHydratingSuppliers={isContactsCacheHydrating}
        />
      )}

      {activeTab === 'stocktake' && (
        <PhysicalStockCountView
          products={products}
          onApplyStockAdjustment={handleApplyStockAdjustment}
          currentUser={currentUser}
          stockAudits={stockAudits}
          canPerformStockCount={isShopOwner || canPerformStockCountsPermission(currentUser)}
          canViewStockQty={hasWorkerPermission(currentUser, 'canViewStockBalance')}
        />
      )}

      {activeTab === 'contacts' && (
        <CustomersSuppliersView
          customers={customers}
          suppliers={suppliers}
          transactions={transactions}
          cashTransactions={cashTransactions}
          products={products}
          currentUser={currentUser}
          offers={offers}
          customerDeposits={customerDeposits}
          customerComplaints={customerComplaints}
          customerReturns={customerReturns}
          storeId={effectiveCloudStoreId || getActiveTenantStoreId()}
          storeName={displayedStoreName}
          storeKraPin={storeProfile?.kraPin}
          onSaveCustomer={handleSaveCustomer}
          onDeleteCustomer={handleDeleteCustomer}
          onSaveSupplier={handleSaveSupplier}
          onDeleteSupplier={handleDeleteSupplier}
          onRecordCustomerDebtPayment={handleRecordCustomerDebtPayment}
          onRecordCustomerDepositOrPayment={handleRecordCustomerDepositOrPayment}
          onProcessCustomerReturn={handleProcessCustomerReturn}
          onSaveCustomerComplaint={handleSaveCustomerComplaint}
          onRecordSupplierPayment={handleRecordSupplierPayment}
          onImportCustomers={handleImportCustomers}
          onImportSuppliers={handleImportSuppliers}
          onNavigateToRestock={(supplierName) => {
            setActiveTab('inventory');
          }}
          onNavigateToInventory={() => {
            setInventoryNavIntent({ nonce: Date.now(), filter: 'all' });
            setActiveTab('inventory');
          }}
          onBack={navigateBack}
          navIntent={contactsNavIntent}
          isQuotaExceeded={isCloudQuotaExceeded}
          isOffline={!isNetworkOnlineForListeners}
          isHydratingContacts={isContactsCacheHydrating}
          onRetryCloudSync={handleRetryQuotaCloudCheck}
        />
      )}

      {activeTab === 'cashmanagement' && (
        <CashManagementView
          cashTransactions={cashTransactions}
          financingFacilities={financingFacilities}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={masterPin}
          products={products}
          customers={customers}
          suppliers={suppliers}
          transactions={transactions}
          expenses={expenses}
          onAddCashTransaction={handleAddCashTransaction}
          onDeleteCashTransaction={handleDeleteCashTransaction}
          onSaveSupplier={handleSaveSupplier}
          onRecordSupplierPayment={handleRecordSupplierPayment}
          onSaveFinancingFacility={handleSaveFinancingFacility}
          onDeleteFinancingFacility={handleDeleteFinancingFacility}
          onRecordFacilityRepayment={handleRecordFacilityRepayment}
          onDisburseFacilityFunds={handleDisburseFacilityFunds}
          onBack={navigateBack}
          onOpenCashInHand={() => setActiveTab('cashinhand')}
          onOpenBankAccounts={() => setActiveTab('bankaccounts')}
          navIntent={cashbookNavIntent}
        />
      )}

      {activeTab === 'cashinhand' && (
        <CashInHandView
          transactions={transactions}
          expenses={expenses}
          cashTransactions={cashTransactions}
          bankAccounts={bankAccounts}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={masterPin}
          storeName={displayedStoreName}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          inPhoneFrame={deviceFormat === 'phone'}
          onAddCashTransaction={handleAddCashTransaction}
          onDeleteCashTransaction={handleDeleteCashTransaction}
          onBack={navigateBack}
          onCloseHome={() => {
            if (workspaceErrorActiveRef.current) {
              resetTransientSubViewsAndModals({ goHome: true });
            } else {
              setViewHistory([]);
              activeTabRef.current = 'pos';
              setRawActiveTab('pos');
              setInventoryLowStockOnly(false);
            }
          }}
          onOpenCashbook={() => setActiveTab('cashmanagement')}
          onOpenBankAccounts={() => setActiveTab('bankaccounts')}
        />
      )}

      {activeTab === 'bankaccounts' && (
        <BankAccountsView
          bankAccounts={bankAccounts}
          transactions={transactions}
          expenses={expenses}
          purchaseOrders={purchaseOrders}
          cashTransactions={cashTransactions}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={masterPin}
          storeName={displayedStoreName}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          inPhoneFrame={deviceFormat === 'phone'}
          onSaveBankAccount={handleSaveBankAccount}
          onDeleteBankAccount={handleDeleteBankAccount}
          onAddCashTransaction={handleAddCashTransaction}
          onDeleteCashTransaction={handleDeleteCashTransaction}
          onBack={navigateBack}
          onCloseHome={() => {
            if (workspaceErrorActiveRef.current) {
              resetTransientSubViewsAndModals({ goHome: true });
            } else {
              setViewHistory([]);
              activeTabRef.current = 'pos';
              setRawActiveTab('pos');
              setInventoryLowStockOnly(false);
            }
          }}
          onOpenCashInHand={() => setActiveTab('cashinhand')}
        />
      )}

      {activeTab === 'expenses' && (
        <ExpensesView
          expenses={expenses}
          currentUser={currentUser}
          onAddExpense={handleAddExpense}
          onDeleteExpense={handleDeleteExpense}
          onBatchUpdateExpenses={setExpenses}
          onOpenAuditLogs={() => setActiveTab('auditlogs')}
          allUsers={allUsers}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          onSaveExpenseCategories={handleSaveExpenseCategories}
          onRenameExpenseCategory={handleRenameExpenseCategory}
          onDeleteExpenseCategory={handleDeleteExpenseCategory}
          bankAccounts={bankAccounts}
        />
      )}

      {activeTab === 'attendance' && (
        <AttendanceView
          attendanceRecords={attendanceRecords}
          allUsers={allUsers}
          currentUser={currentUser}
          transactions={transactions}
          commissionPayouts={commissionPayouts}
          workerLoans={workerLoans}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
          onPayCommission={handlePayCommission}
          onUpdateUserCommissionRate={handleUpdateUserCommissionRate}
          onUpdateUserCommissionSettings={handleUpdateUserCommissionSettings}
          onReattributeSale={handleReattributeSale}
          onIssueLoan={handleIssueWorkerLoan}
          onRepayLoan={handleRepayWorkerLoan}
          onUpdateLoanStatus={handleUpdateWorkerLoanStatus}
          onAddUser={handleAddUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
          onOpenStaffModal={() => setShowStaffModal(true)}
          salaryPayouts={salaryPayouts}
          onPaySalary={handlePaySalary}
          onUpdateUserSalarySettings={handleUpdateUserSalarySettings}
          expenses={expenses}
          onAddExpense={handleAddExpense}
          storeName={displayedStoreName}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
        />
      )}

      {activeTab === 'reports' && (
        <ReportsView
          transactions={transactions}
          products={products}
          customers={customers}
          suppliers={suppliers}
          expenses={expenses}
          purchaseOrders={purchaseOrders}
          purchaseReturns={purchaseReturns}
          onlineOrders={onlineOrders}
          cashTransactions={cashTransactions}
          workerLoans={workerLoans}
          financingFacilities={financingFacilities}
          customerReturns={customerReturns}
          auditLogs={auditLogs}
          onUpdateTransaction={handleUpdateTransaction}
          onDeleteTransaction={handleDeleteTransaction}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          masterPin={masterPin}
          allUsers={allUsers}
          salaryPayouts={salaryPayouts}
          commissionPayouts={commissionPayouts}
          storeName={displayedStoreName}
          storeKraPin={storeProfile?.kraPin}
          onAddExpense={handleAddExpense}
          inPhoneFrame={deviceFormat === 'phone'}
          onBack={navigateBack}
          groupBranches={groupBranches}
          onOpenMultiBranch={() => setShowMultiBranchModal(true)}
          onSyncDateRangeFromCloud={handleSyncReportDateRange}
          onLoadMoreSales={handleLoadMoreOlderSales}
          salesBackfillProgress={salesBackfillProgress}
          onBackfillAllSales={handleBackfillAllSales}
          skippedMirrorSalesCount={skippedMirrorSales.length}
          onOpenSkippedSales={() => setShowSkippedSalesModal(true)}
          syncError={lastSyncError || getSyncDiagnostics(effectiveCloudStoreId || getActiveTenantStoreId()).lastError}
          onRetrySync={() => void handleManualCloudRefresh({ forceOverrideCooldown: true })}
          currentUser={currentUser}
          navIntent={reportsNavIntent}
          onNavigateToInventory={(filter) => {
            setInventoryNavIntent({ nonce: Date.now(), filter });
            setActiveTab('inventory');
          }}
          onNavigateToCashbook={(tab, methodFilter) => {
            setCashbookNavIntent({
              nonce: Date.now(),
              tab: tab || 'ledger',
              typeFilter: 'ALL',
              paymentMethodFilter: methodFilter || 'ALL',
            });
            setActiveTab('cashmanagement');
          }}
          onOpenCashInHand={() => setActiveTab('cashinhand')}
          onAddCustomer={handleAddCustomer}
          onOpenCustomerProfile={handleOpenCustomerProfile}
          onOpenMySales={() => setActiveTab('mysales')}
        />
      )}

      {activeTab === 'mysales' && (
        <>
          <MySalesView
            transactions={transactions}
            currentUser={currentUser}
            currentUserEmail={firebaseUser?.email}
            canViewOwnSales={isShopOwner || canViewOwnSalesPermission(currentUser)}
            canViewTodayShiftTotal={isShopOwner || canViewTodayShiftTotalPermission(currentUser)}
            canViewAllSales={isShopOwner || canViewAllSalesPermission(currentUser)}
            onViewReceipt={(tx) => setMySalesReceiptTx(tx)}
            onBack={navigateBack}
            inPhoneFrame={deviceFormat === 'phone'}
          />
          {mySalesReceiptTx && (
            <ReceiptModal
              transaction={mySalesReceiptTx}
              storeName={displayedStoreName}
              activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
              storeKraPin={storeProfile?.kraPin}
              shopFeatures={storeProfile?.features}
              customers={customers}
              onOpenCustomerProfile={(custId, custName) => {
                setMySalesReceiptTx(null);
                handleOpenCustomerProfile(custId, custName);
              }}
              canReprint={true}
              isReprint={true}
              onClose={() => setMySalesReceiptTx(null)}
            />
          )}
        </>
      )}

      {activeTab === 'auditlogs' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <AuditLogsView
            logs={auditLogs}
            onClose={navigateBack}
          />
        </div>
      )}

      {activeTab === 'onlinestore' && (
        <OnlineStorefrontView
          products={products}
          offers={offers}
          stores={stores}
          onPlaceOrder={handlePlaceOnlineOrder}
          activeStore={stores.find((s) => s.id === activeStoreId) || stores[0]}
          storeProfile={activeBranchProfile || storeProfile}
          activeCloudStoreId={resolvedSettingsStoreId}
        />
      )}

      {activeTab === 'onlineorders' && (
        <OnlineOrdersManagerView
          orders={onlineOrders}
          offers={offers}
          stores={stores}
          customers={customers}
          onAddCustomer={handleAddCustomer}
          products={products}
          activeStore={stores.find((s) => s.id === activeStoreId) || stores[0]}
          activeCloudStoreId={resolvedSettingsStoreId}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onAddOffer={handleAddOffer}
          onToggleOffer={handleToggleOffer}
          onDeleteOffer={handleDeleteOffer}
          onUpdateStoreWhatsApp={(storeId, whatsappNum) => {
            setStores((prev) =>
              prev.map((s) => (s.id === storeId ? { ...s, whatsappPhone: whatsappNum } : s))
            );
            const targetCloudId = effectiveCloudStoreId || getActiveTenantStoreId();
            if (isShopOwner && storeProfile) {
              const nextOnline = {
                enabled: storeProfile.onlineStoreSettings?.enabled ?? true,
                storefrontName: storeProfile.onlineStoreSettings?.storefrontName || storeProfile.storeName,
                tagline: storeProfile.onlineStoreSettings?.tagline || '',
                enableDelivery: storeProfile.onlineStoreSettings?.enableDelivery ?? true,
                deliveryFee: storeProfile.onlineStoreSettings?.deliveryFee ?? 300,
                freeDeliveryThreshold: storeProfile.onlineStoreSettings?.freeDeliveryThreshold ?? 3000,
                enableStorePickup: storeProfile.onlineStoreSettings?.enableStorePickup ?? true,
                acceptMpesa: storeProfile.onlineStoreSettings?.acceptMpesa ?? true,
                acceptCard: storeProfile.onlineStoreSettings?.acceptCard ?? true,
                acceptCashOnDelivery: storeProfile.onlineStoreSettings?.acceptCashOnDelivery ?? true,
                ...storeProfile.onlineStoreSettings,
                whatsappPhone: whatsappNum,
                updatedAt: new Date().toISOString(),
              };
              setStoreProfile((prev) =>
                prev ? { ...prev, onlineStoreSettings: nextOnline } : prev
              );
              if (
                !isClientDemoMode &&
                targetCloudId &&
                targetCloudId !== '__unauthenticated__' &&
                isAuthorizedCloudUser(firebaseUser)
              ) {
                updateStoreProfileDetails(targetCloudId, { onlineStoreSettings: nextOnline }).catch(
                  () => {}
                );
              }
            }
          }}
        />
      )}

      {activeTab === 'settings' && (
        <DataManagementView
          products={products}
          categories={categories}
          customers={customers}
          suppliers={suppliers}
          transactions={transactions}
          expenses={expenses}
          attendanceRecords={attendanceRecords}
          allUsers={allUsers}
          onAddUser={handleAddUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
          onImportData={handleImportData}
          onDeduplicateProducts={handleDeduplicateCatalog}
          onResetSampleData={handleResetData}
          onClearTransactions={handleClearTransactions}
          onClearExpenses={handleClearExpenses}
          displayTheme={displayTheme}
          onChangeDisplayTheme={setDisplayTheme}
          fontScale={fontScale}
          onChangeFontScale={setFontScale}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          onOpenCloudSync={() => setShowCloudSyncModal(true)}
          onTriggerSync={syncPendingQueueToCloud}
          onPullFromCloud={() => handlePullFromCloud({ fullRebuild: false })}
          onFullResync={() => handlePullFromCloud({ fullRebuild: true })}
          onRepairResync={handleRepairFullResync}
          onEmergencyRestore={handleRestoreEmergencyBackup}
          deviceFormat={deviceFormat}
          onChangeDeviceFormat={setDeviceFormat}
          requirePinOnStartup={requirePinOnStartup}
          onToggleRequirePinOnStartup={handleToggleRequirePinOnStartup}
          masterPin={masterPin}
          onUpdateMasterPin={handleUpdateMasterPin}
          onLockNow={() => setIsTerminalLocked(true)}
          onOpenAuditLogs={() => setActiveTab('auditlogs')}
          stores={stores}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          activeStoreName={displayedStoreName}
          accountEmail={firebaseUser?.email || storeProfile?.ownerEmail || cachedCloudSession?.email || ''}
          ownerDisplayName={currentUser?.name || firebaseUser?.displayName || ''}
          ownerPhone={activeBranchProfile?.phone || storeProfile?.phone || currentUser?.phone || ''}
          isMultiBranch={Boolean(storeProfile?.isMultiBranch || groupBranches.length > 1)}
          businessGroupName={storeProfile?.businessGroupName || ''}
          branchCount={Math.max(1, groupBranches.length)}
          onOpenMultiBranch={() => setShowMultiBranchModal(true)}
          biometricUnlockEnabled={biometricUnlockEnabled}
          onToggleBiometricUnlock={handleToggleBiometricUnlock}
          onChangePasswordOrPin={handleChangePasswordOrPin}
          onOpenStoreManager={() => setShowStoreManagerModal(true)}
          onOpenCategoryManager={() => setShowCategoryManagerModal(true)}
          onOpenExpenseCategoryManager={() => setShowExpenseCategoryManagerModal(true)}
          lastSyncedTime={lastSyncedTime}
          lastSyncError={lastSyncError || getSyncDiagnostics(effectiveCloudStoreId || getActiveTenantStoreId()).lastError}
          lastSyncDocCount={lastSyncDocCount}
          pendingQueueCount={pendingQueueCount}
          onCloudSyncSuccess={() => {
            setCloudSyncStatus('synced');
            setLastSyncedTime(new Date().toLocaleTimeString());
          }}
          onCloudSyncError={() =>
            setCloudSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error')
          }
          storeKraPin={(activeBranchProfile || storeProfile)?.kraPin || (activeBranchProfile || storeProfile)?.storeSettings?.kraPin}
          onUpdateStoreKraPin={async (nextKraPin) => {
            const cleanPin = (nextKraPin || '').trim().toUpperCase();
            const targetCloudStoreId =
              effectiveCloudStoreId || primaryCloudStoreId || getActiveTenantStoreId();
            const saveRes = saveUnifiedStoreSettingsLocal(
              targetCloudStoreId,
              { kraPin: cleanPin },
              { allowClearKeys: ['kraPin'] }
            );
            setStoreProfile((prev) => {
              if (!prev) return prev;
              const updated = {
                ...prev,
                kraPin: cleanPin,
                storeSettings: saveRes.settings,
                updatedAt: new Date().toISOString(),
              };
              safeSetJSON('rofani_pos_store_profile', updated);
              return updated;
            });
            setGroupBranches((prev) =>
              prev.map((b) =>
                b.id === targetCloudStoreId
                  ? { ...b, kraPin: cleanPin, storeSettings: saveRes.settings }
                  : b
              )
            );
            if (
              !isClientDemoMode &&
              targetCloudStoreId &&
              targetCloudStoreId !== '__unauthenticated__' &&
              isAuthorizedCloudUser(firebaseUser)
            ) {
              await updateStoreProfileDetails(targetCloudStoreId, {
                kraPin: cleanPin,
                storeSettings: saveRes.settings,
              });
            }
          }}
          onUpdateStoreName={handleUpdateStoreName}
          storePhoneValue={
            (activeBranchProfile || storeProfile)?.phone ||
            (activeBranchProfile || storeProfile)?.storeSettings?.phone ||
            stores[0]?.phone ||
            ''
          }
          onUpdateStorePhone={handleUpdateStorePhone}
          paybillTillNumber={
            (activeBranchProfile || storeProfile)?.mpesaShortcode ||
            (activeBranchProfile || storeProfile)?.tillNumber ||
            (activeBranchProfile || storeProfile)?.mpesaTill ||
            (activeBranchProfile || storeProfile)?.storeSettings?.paybillTillNumber ||
            (activeBranchProfile || storeProfile)?.storeSettings?.tillNumber ||
            (activeBranchProfile || storeProfile)?.storeSettings?.mpesaTill ||
            ''
          }
          onUpdatePaybillTillNumber={handleUpdatePaybillTillNumber}
          onSaveStoreIdentity={handleSaveStoreIdentity}
          onRefreshStoreSettings={handleRefreshStoreSettingsFromCloudAndLocal}
          onSwitchToBlankPos={handleSwitchToBlankRofaniPos}
          onZeroTransactionsAndResetStock={handleZeroTransactionsAndResetStock}
          openZeroResetSignal={openZeroResetSignal}
          openStorageAnalyzerSignal={openStorageAnalyzerSignal}
          onOpenShopQrShare={() => setShowShopQrModal(true)}
          onPreview9PmSummary={() => {
            if (!isShopOwner) {
              notifyOwnerAccessRequired();
              return;
            }
            setShow9PmSummaryModal(true);
          }}
          confirmedBackupEmail={
            (activeBranchProfile || storeProfile)?.backupEmail ||
            (activeBranchProfile || storeProfile)?.storeSettings?.backupEmail ||
            ''
          }
          backupEmailConfirmed={Boolean((activeBranchProfile || storeProfile)?.backupEmailConfirmed)}
          onConfirmBackupEmail={handleConfirmBackupEmail}
          businessType={activeBusinessType}
          businessTypes={activeBusinessTypes}
          customBusinessLines={activeCustomBusinessLines}
          onUpdateBusinessType={handleUpdateBusinessType}
          onUpdateBusinessTypes={handleUpdateBusinessTypes}
          onLoadRecommendedCategories={(bts, customLines) =>
            handleLoadRecommendedCategories(bts, customLines)
          }
          currentUser={currentUser}
          isShopOwner={isShopOwner}
          isSuperAdmin={isSuperAdmin}
          storeProfile={activeBranchProfile || storeProfile}
          isClientDemoMode={isClientDemoMode}
          storeFeatures={storeProfile?.features}
          onUpdateShopFeatures={handleUpdateShopFeatures}
          onUpdateCompanySettings={handleUpdateCompanySettings}
          onDeleteThisShop={handleDeleteThisShop}
          offersCount={offers.length}
          stockAuditsCount={stockAudits.length}
          badStockCount={badStockRecords.length}
          purchaseOrders={purchaseOrders}
          purchaseReturns={purchaseReturns}
          cashTransactions={cashTransactions}
          onlineOrders={onlineOrders}
          offers={offers}
          stockAudits={stockAudits}
          badStockRecords={badStockRecords}
          workerLoans={workerLoans}
          financingFacilities={financingFacilities}
        />
      )}

      {activeTab === 'menu' && (
        <AppMenuView
          onSelectTab={(tab) => setActiveTab(tab as any)}
          onOpenCloudSync={isShopOwner ? () => setShowCloudSyncModal(true) : undefined}
          onRepairResync={handleRepairFullResync}
          onOpenStoreManager={canManageBranches ? () => setShowStoreManagerModal(true) : undefined}
          onOpenMultiBranch={canManageBranches ? () => setShowMultiBranchModal(true) : undefined}
          isMultiBranch={Boolean(storeProfile?.isMultiBranch || groupBranches.length > 1)}
          businessGroupName={storeProfile?.businessGroupName || ''}
          branchCount={Math.max(1, groupBranches.length)}
          onOpenInstallModal={() => setShowInstallModal(true)}
          onOpenEmailBackup={isShopOwner ? () => setShowDailyEmailBackupModal(true) : undefined}
          onToggleAutoBackup={
            isShopOwner
              ? (enabled, email, scheduledTime) =>
                  handleConfirmBackupEmail(email, enabled, scheduledTime)
              : undefined
          }
          onDownloadBackupPhone={
            isShopOwner
              ? () => {
                  try {
                    const payload = buildCompleteStoreBackupPayload({
                      storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
                      accountEmail:
                        firebaseUser?.email ||
                        storeProfile?.ownerEmail ||
                        cachedCloudSession?.email ||
                        '',
                      storeName: displayedStoreName,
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
                      bankAccounts,
                      onlineOrders,
                      offers,
                      stockAudits,
                      badStockRecords,
                      workerLoans,
                      financingFacilities,
                    });
                    const fileName = getStoreBackupFileName(displayedStoreName);
                    triggerBrowserDownload(JSON.stringify(payload, null, 2), fileName);
                    recordLastBackupMeta({
                      timestamp: new Date().toISOString(),
                      method: 'local_download',
                      fileName,
                      productsCount: products.length,
                      categoriesCount: categories.length,
                      salesCount: transactions.length,
                      customersCount: customers.length,
                      storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
                      storeName: displayedStoreName,
                    });
                    setBackupBanner({
                      message: `Saved ${fileName} backup to your device.`,
                      type: 'success',
                    });
                  } catch (err) {
                    setBackupBanner({
                      message: err instanceof Error ? err.message : 'Failed to create device backup.',
                      type: 'error',
                    });
                  }
                }
              : undefined
          }
          onRestoreBackupFile={isShopOwner ? () => setActiveTab('settings') : undefined}
          onRestoreBackupPayload={isShopOwner ? handleImportData : undefined}
          onOpenZeroTransactionsReset={
            isShopOwner
              ? () => {
                  setActiveTab('settings');
                  setOpenZeroResetSignal((n) => n + 1);
                }
              : undefined
          }
          onOpenWhatsAppTemplates={() => setShowWhatsAppTemplatesModal(true)}
          onOpenBulkSms={() => setShowBulkSmsModal(true)}
          onOpenStockAlerts={() => setShowStockAlertModal(true)}
          onOpenAiAssistant={() => setShowAiAssistantModal(true)}
          onOpenBarcodePrinter={() => setShowPrintBarcodesModal(true)}
          onTriggerSync={syncPendingQueueToCloud}
          onManualRefresh={handleManualCloudRefresh}
          isManualRefreshing={isManualRefreshing}
          onSwitchToComputer={() => setDeviceFormat('computer')}
          lowStockCount={lowStockCount}
          storeName={displayedStoreName}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          lastSyncedTime={lastSyncedTime}
          lastSyncError={lastSyncError || getSyncDiagnostics(effectiveCloudStoreId || getActiveTenantStoreId()).lastError}
          lastSyncDocCount={lastSyncDocCount}
          currentUser={currentUser}
          allUsers={allUsers}
          masterPin={isShopOwner ? masterPin : ''}
          cloudSyncStatus={cloudSyncStatus}
          inPhoneFrame={deviceFormat === 'phone'}
          isOwnerAccount={isOwnerAccount}
          storeProfile={storeProfile}
          onOpenPlansPricing={isShopOwner ? () => setShowPlansModal(true) : undefined}
          onOpenSuperAdmin={isSuperAdmin ? () => setShowSuperAdminModal(true) : undefined}
          onOpenAboutUs={() => setActiveTab('about')}
          onOpenShopQrShare={isShopOwner ? () => setShowShopQrModal(true) : undefined}
          onOpenDigitalBusinessCard={isShopOwner ? () => setShowBusinessCardModal(true) : undefined}
          onOpenSuggestFeature={isShopOwner ? () => setShowSuggestFeatureModal(true) : undefined}
          onSignOutCloud={performFullSignOut}
          onLockTerminal={() => setIsTerminalLocked(true)}
          onSwitchToOwnerPin={() => openOwnerPinUnlockModal('reports', 'switch_owner')}
          cloudUserEmail={firebaseUser?.email}
          isClientDemoMode={isClientDemoMode}
          onStartClientDemo={isShopOwner ? handleStartClientDemo : undefined}
          onExitClientDemo={isShopOwner ? handleExitClientDemo : undefined}
          onNavigateReports={(reportId) => {
            setReportsNavIntent({ nonce: Date.now(), reportId });
            setActiveTab('reports');
          }}
          onNavigatePurchasing={(subTab) => {
            setPurchasingNavIntent({ nonce: Date.now(), subTab });
            setActiveTab('purchasing');
          }}
          onNavigateContacts={(subView) => {
            setContactsNavIntent({
              nonce: Date.now(),
              tab: 'customers',
              subView: subView || 'directory',
              ...(subView === 'directory' ? { customerFilter: 'all' } : {}),
              resetModals: true,
            });
            setActiveTab('contacts');
          }}
          onNavigateCashbook={(tab) => {
            setCashbookNavIntent({ nonce: Date.now(), tab: tab || 'ledger' });
            setActiveTab('cashmanagement');
          }}
          onOpenImportItems={() => {
            setInventoryNavIntent({ nonce: Date.now(), filter: 'all', openImport: true });
            setActiveTab('inventory');
          }}
          products={products}
          transactions={transactions}
          expenses={expenses}
          cashTransactions={cashTransactions}
          bankAccounts={bankAccounts}
          purchaseOrders={purchaseOrders}
          customers={customers}
          onAddCustomer={handleAddCustomer}
          suppliers={suppliers}
          recycleBin={recycleBin}
          closedFinancialYears={closedFinancialYears}
          onRestoreFromRecycleBin={handleRestoreFromRecycleBin}
          onPermanentDeleteFromRecycleBin={handlePermanentDeleteFromRecycleBin}
          onEmptyRecycleBin={handleEmptyRecycleBin}
          onAutoFixReconcileData={handleAutoFixReconcileData}
          onCloseFinancialYear={handleCloseFinancialYear}
          storesCount={stores.length}
          pendingPurchaseOrdersCount={purchaseOrders.filter((p) => p.status === 'Pending').length}
          pendingOnlineOrdersCount={onlineOrders.filter((o) => o.orderStatus === 'Pending').length}
          creditCustomersCount={customers.filter((c) => (c.currentBalanceDue || 0) > 0).length}
          auditLogsCount={auditLogs.length}
          offersCount={offers.length}
          stockAuditsCount={stockAudits.length}
          badStockCount={badStockRecords.length}
          onOpenStorageAnalyzer={() => {
            setActiveTab('settings');
            setOpenStorageAnalyzerSignal((n) => n + 1);
          }}
          onBack={navigateBack}
        />
      )}

      {activeTab === 'about' && (
        <AboutUsView
          onBack={navigateBack}
          onOpenPlansPricing={() => setShowPlansModal(true)}
          onOpenAiAssistant={() => setShowAiAssistantModal(true)}
          onOpenSuggestFeature={() => setShowSuggestFeatureModal(true)}
          onStartClientDemo={!isClientDemoMode ? handleStartClientDemo : undefined}
          inPhoneFrame={deviceFormat === 'phone'}
        />
      )}
    </>
    );
  };

  const hasCachedOwnerAccess =
    typeof window !== 'undefined' &&
    localStorage.getItem(VERIFIED_OWNER_CACHE_KEY) === '1';
  const hasOfflineOwnerCacheAvailable =
    hasCachedOwnerAccess ||
    Boolean(cachedCloudSession?.uid) ||
    Boolean(storeProfile?.id) ||
    (typeof window !== 'undefined' &&
      localStorage.getItem(OFFLINE_OWNER_CACHE_AVAILABLE_KEY) === '1');
  const hasCachedVerifiedSession =
    hasCachedOwnerAccess ||
    Boolean(cachedCloudSession?.uid) ||
    Boolean(storeProfile) ||
    Boolean(staffPinSession?.storeId);

  // Never bounce to the landing screen while Firebase onAuthStateChanged or getRedirectResult is still resolving
  if (
    !isClientDemoMode &&
    ((isRedirectResultLoading && !isAuthorizedCloudUser(firebaseUser)) ||
      (!isFirebaseAuthReady && !hasCachedVerifiedSession && !pendingStaffInvite))
  ) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
          <p className="text-xs text-slate-400 font-semibold tracking-wide">
            {isRedirectResultLoading
              ? 'Completing Google sign-in...'
              : 'Connecting to Rofani POS Cloud...'}
          </p>
        </div>
      </div>
    );
  }

  // Never log out an active cached session just because the Firebase Auth hydration timer fired early.
  // Only show MerchantAuthScreen when Firebase Auth has genuinely settled as signed-out (or for unauthenticated cold starts),
  // OR when a ?staffStore= invite link requires verifying staff authorization for that store.
  const isWaitingForCachedAuthHydration = !hasAuthSettledFromFirebase && hasCachedVerifiedSession;
  const needsStaffInviteAuthScreen = Boolean(
    !isClientDemoMode &&
      !isSuperAdminEmailActive &&
      pendingStaffInvite &&
      verifiedStaffStoreId !== pendingStaffInvite.storeId &&
      staffPinSession?.storeId !== pendingStaffInvite.storeId
  );

  if (needsStaffInviteAuthScreen && pendingStaffInvite) {
    if (isVerifyingStaffAccess) {
      return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 flex flex-col items-center gap-3 shadow-xl">
            <RefreshCw className="w-6 h-6 text-sky-400 animate-spin" />
            <p className="text-sm font-bold text-white">
              Connecting to {pendingStaffInvite.storeName}...
            </p>
            <p className="text-xs text-slate-400">Verifying your staff authorization</p>
          </div>
        </div>
      );
    }

    return (
      <MerchantAuthScreen
        staffInvite={pendingStaffInvite}
        staffAuthError={staffAuthError}
        externalError={authRedirectError}
        signedInUserEmail={
          isAuthorizedCloudUser(firebaseUser) ? firebaseUser?.email || null : null
        }
        unverifiedUserEmail={
          firebaseUser && !firebaseUser.emailVerified && !firebaseUser.isAnonymous
            ? firebaseUser.email || null
            : null
        }
        isVerifyingStaffAccess={isVerifyingStaffAccess}
        onEmailVerifiedCheck={async () => {
          const refreshed = await reloadCurrentAuthUser();
          if (refreshed) {
            setFirebaseUser(refreshed);
            if (refreshed.emailVerified) {
              setStaffAuthError(null);
              return true;
            }
          }
          return false;
        }}
        onSignOutCloud={async () => {
          setStaffAuthError(null);
          setAuthRedirectError(null);
          setVerifiedStaffStoreId(null);
          await clearAllCachedAuthFlags();
          await signOutFromCloud();
        }}
        onVerifyStaffPinLogin={handleVerifyStaffPinLogin}
        onClearStaffInvite={handleClearStaffInviteMode}
      />
    );
  }

  if (
    !isClientDemoMode &&
    !staffPinSession &&
    isFirebaseAuthReady &&
    !isRedirectResultLoading &&
    !isWaitingForCachedAuthHydration &&
    !isAuthorizedCloudUser(firebaseUser) &&
    !allowOfflineOwnerMode &&
    !hasCachedOwnerAccess
  ) {
    return (
      <MerchantAuthScreen
        hasOfflineOwnerCache={hasOfflineOwnerCacheAvailable}
        initialReferralCode={pendingReferralCode}
        externalError={authRedirectError}
        onReferralCodeChange={updatePendingReferralCode}
        onStartClientDemo={handleStartClientDemo}
        onContinueOfflineOwner={() => {
          try {
            localStorage.setItem(VERIFIED_OWNER_CACHE_KEY, '1');
            localStorage.setItem(OFFLINE_OWNER_CACHE_AVAILABLE_KEY, '1');
          } catch {}
          const fallbackScope =
            storeProfile?.id && storeProfile.id !== UNAUTHENTICATED_SCOPE_ID
              ? storeProfile.id
              : OWNER_PRIMARY_STORE_ID;
          setActiveTenantStoreId(fallbackScope);
          setAllowOfflineOwnerMode(true);
        }}
      />
    );
  }

  const isWaitingForInitialProfile = Boolean(
    isAuthorizedCloudUser(firebaseUser) &&
      !isOwnerAccount &&
      !isSuperAdminEmailActive &&
      !isStaffInviteModeActive &&
      !storeProfile &&
      !allowOfflineOwnerMode &&
      (isCheckingStoreProfile ||
        (Boolean(firebaseUser?.uid) &&
          resolvedProfileCheckUid !== firebaseUser?.uid &&
          canAttemptCloudRead()))
  );

  if (isWaitingForInitialProfile) {
    return (
      <div className="min-h-screen bg-[#0f172a] text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-6 flex flex-col items-center gap-3 shadow-xl max-w-sm w-full text-center">
          <RefreshCw className="w-6 h-6 text-sky-400 animate-spin" />
          <p className="text-sm font-bold text-white">Setting Up Store Workspace...</p>
          <p className="text-xs text-slate-400">Checking your cloud store profile</p>
          {hasOfflineOwnerCacheAvailable && (
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(VERIFIED_OWNER_CACHE_KEY, '1');
                } catch {}
                setAllowOfflineOwnerMode(true);
                setIsCheckingStoreProfile(false);
              }}
              className="mt-1 text-[11px] font-semibold text-slate-400 hover:text-sky-300 underline underline-offset-4 transition cursor-pointer"
            >
              Continue with cached Rofani POS offline terminal
            </button>
          )}
        </div>
      </div>
    );
  }

  if (
    isAuthorizedCloudUser(firebaseUser) &&
    !isOwnerAccount &&
    !isSuperAdminEmailActive &&
    !isStaffInviteModeActive &&
    !isCheckingStoreProfile &&
    !storeProfile &&
    !allowOfflineOwnerMode &&
    resolvedProfileCheckUid === firebaseUser?.uid
  ) {
    const onboardingScopeId = firebaseUser?.uid ? `onboarding_${firebaseUser.uid}` : 'onboarding';
    return (
      <LanguageProvider
        storeId={onboardingScopeId}
        onPersistLanguage={(nextLang) => {
          setActiveLanguage(nextLang);
        }}
      >
        <CurrencyProvider
          storeId={onboardingScopeId}
          currency={activeCurrency || DEFAULT_STORE_CURRENCY}
          onPersistCurrency={(nextCurrency) => {
            setActiveCurrency(nextCurrency);
          }}
        >
        <StoreOnboardingModal
          userEmail={firebaseUser?.email || ''}
          userDisplayName={firebaseUser?.displayName || undefined}
          initialReferralCode={pendingReferralCode}
          onCreateStore={async (formData) => {
            if (!firebaseUser?.uid || !firebaseUser?.email) {
              throw new Error('Verified Google session is required.');
            }
            const chosenLang = normalizeLanguageCode(formData.language || activeLanguage);
            const chosenCurrency = normalizeCurrencyCode(formData.currency || activeCurrency);
            const chosenTypes = normalizeBusinessTypesList(
              formData.businessTypes,
              formData.businessType
            );
            const chosenCustomLines = normalizeCustomBusinessLines(formData.customBusinessLines);
            const created = await createMerchantStoreProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName || undefined,
              storeName: formData.storeName,
              businessType: chosenTypes[0],
              businessTypes: chosenTypes,
              customBusinessLines: chosenCustomLines,
              language: chosenLang,
              currency: chosenCurrency,
              phone: formData.phone,
              kraPin: formData.kraPin,
              mpesaShortcode: formData.mpesaShortcode,
              mpesaShortcodeType: formData.mpesaShortcodeType,
              referralCode: formData.referralCode || pendingReferralCode,
              features: formData.features,
            });
            prevTenantScopeRef.current = created.id;
            reloadAppStateForTenantScope(created.id, false, created);
            saveStoreLanguageLocal(chosenLang, created.id);
            setActiveLanguage(chosenLang);
            saveStoreCurrencyLocal(chosenCurrency, created.id);
            setActiveCurrency(chosenCurrency);
            const appliedFeatures = syncShopFeaturesToModuleSettings(
              created.features || formData.features || DEFAULT_SHOP_FEATURES,
              created.id
            );
            updatePendingReferralCode('');
            setStoreProfile(created);
            safeSetJSON('rofani_pos_store_profile', created);
            saveUnifiedStoreSettingsLocal(created.id, {
              businessType: chosenTypes[0],
              businessTypes: chosenTypes,
              customBusinessLines: chosenCustomLines,
            });
            safeSetJSON('rofani_settings_tax_mode', appliedFeatures.enableTax ? 'vat' : 'none');
            safeSetJSON('rofani_settings_enable_vat', appliedFeatures.enableTax);
            handleLoadRecommendedCategories(chosenTypes, chosenCustomLines, {
              replaceBlankInitial: true,
            });
            if (created.referredBy) {
              setReferralRewardToast({
                kind: 'welcome',
                message: `🎁 Welcome Bonus! Referred by ${created.referredByStoreName || 'a fellow merchant'} — 22 Days Free unlocked!`,
                subtext: `You received +15 extra free trial days on top of the 7-day standard trial.`,
              });
            }
            setStores([
              {
                id: 'store-main',
                name: created.storeName,
                code: 'MAIN-01',
                city: '',
                address: '',
                phone: created.phone || '',
                isMainBranch: true,
                active: true,
              },
            ]);
            setActiveStoreId('store-main');
            setIsTerminalLocked(false);
          }}
        />
        </CurrencyProvider>
      </LanguageProvider>
    );
  }

  const handleSubscriptionProfileUpdated = (updated: StoreSubscriptionProfile) => {
    const primaryId =
      primaryCloudStoreId || (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '');
    if (updated.id === primaryId || !updated.isBranchStore) {
      setStoreProfile(updated);
      safeSetJSON('rofani_pos_store_profile', updated);
    }
    if (primaryId) {
      setGroupBranches((prev) => {
        const next = prev.some((b) => b.id === updated.id)
          ? prev.map((b) => (b.id === updated.id ? updated : b))
          : [...prev, updated];
        saveCachedGroupBranches(primaryId, next);
        return next;
      });
    }
    if (plansTargetBranch?.id === updated.id) {
      setPlansTargetBranch(updated);
    }
  };

  const resolvedPlanBranchProfile =
    plansTargetBranch || activeBranchProfile || storeProfile;

  const lockedBranchTarget = activeBranchProfile || storeProfile;
  const isSuperAdminPaywallBypass = Boolean(
    isOwnerAccount || isSuperAdminEmailActive || isMasterOwnerStore(lockedBranchTarget)
  );
  const effectiveActiveBranchStatus = lockedBranchTarget
    ? getEffectiveBranchStatus(lockedBranchTarget, isSuperAdminPaywallBypass)
    : 'trial';
  const isSubscriptionExpired =
    !isClientDemoMode &&
    !isSuperAdminPaywallBypass &&
    Boolean(lockedBranchTarget) &&
    (effectiveActiveBranchStatus === 'expired' ||
      effectiveActiveBranchStatus === 'suspended' ||
      Boolean(lockedBranchTarget?.licensePendingActivation));

  if (
    !isClientDemoMode &&
    !isSuperAdminPaywallBypass &&
    (isAuthorizedCloudUser(firebaseUser) || Boolean(staffPinSession)) &&
    isSubscriptionExpired &&
    lockedBranchTarget
  ) {
    if (isStaffInviteModeActive) {
      return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-3xl p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold text-white">Store Plan Renewal Needed</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              The subscription for <strong className="text-white">{displayedStoreName}</strong> needs renewal. Please ask the Shop Owner to renew the store plan from their owner device.
            </p>
            <button
              type="button"
              onClick={performFullSignOut}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-950 border border-slate-700 text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <LogOut className="w-4 h-4 text-rose-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      );
    }
    return (
      <LanguageProvider
        storeId={resolvedSettingsStoreId}
        remoteLanguage={remoteStoreLanguage}
        onPersistLanguage={handlePersistStoreLanguage}
      >
        <CurrencyProvider
          storeId={resolvedSettingsStoreId}
          currency={activeCurrency}
          onPersistCurrency={handlePersistStoreCurrency}
        >
        <div className="min-h-screen bg-[#0f172a]">
          <SubscriptionPlansModal
            isOpen={true}
            isExpiredLock={true}
            isOwnerAccount={false}
            storeId={
              lockedBranchTarget.id || effectiveCloudStoreId || firebaseUser!.uid
            }
            storeProfile={lockedBranchTarget}
            primaryProfile={storeProfile}
            groupBranches={groupBranches}
            onSwitchBranch={handleSwitchBranchStore}
            onSubscriptionUpdated={handleSubscriptionProfileUpdated}
            onOpenAiAssistant={() => setShowAiAssistantModal(true)}
          />
          <AIAssistantModal
            isOpen={showAiAssistantModal}
            onClose={() => setShowAiAssistantModal(false)}
            activeStoreName={
              stores.find((s) => s.id === activeStoreId)?.name ||
              lockedBranchTarget?.storeName ||
              'Rofani POS'
            }
            workerRole={currentUser.role}
            activeTab={activeTab}
            lowStockCount={lowStockCount}
            totalProductsCount={products.length}
            totalSalesToday={isShopOwner ? todaySales : 0}
            pendingSyncCount={getPendingSyncCount()}
            products={products}
            transactions={isShopOwner ? transactions : []}
            onOpenPredictiveRestock={() => setActiveTab('inventory')}
            onNavigateAction={handleAiQuickNavigate}
          />
        </div>
        </CurrencyProvider>
      </LanguageProvider>
    );
  }

  // If Mobile Phone Format is active, render PhoneDeviceFrame view
  if (deviceFormat === 'phone') {
    return (
      <LanguageProvider
        storeId={resolvedSettingsStoreId}
        remoteLanguage={remoteStoreLanguage}
        onPersistLanguage={handlePersistStoreLanguage}
      >
        <CurrencyProvider
          storeId={resolvedSettingsStoreId}
          currency={activeCurrency}
          onPersistCurrency={handlePersistStoreCurrency}
        >
        <div className="min-h-dvh h-dvh sm:h-auto sm:min-h-dvh bg-slate-900 sm:bg-slate-950 text-slate-100 flex flex-col font-sans print-unlock-overflow">
        <PhoneDeviceFrame
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'inventory') setInventoryLowStockOnly(false);
          }}
          onBack={navigateBack}
          onSelectStockAlertFilter={() => setInventoryLowStockOnly(true)}
          phoneOrientation={phoneOrientation}
          phoneModel={phoneModel}
          onToggleOrientation={() =>
            setPhoneOrientation((prev) => (prev === 'portrait' ? 'landscape' : 'portrait'))
          }
          onChangeModel={(model) => setPhoneModel(model)}
          onSwitchToComputer={() => setDeviceFormat('computer')}
          currentUser={currentUser}
          storeName={displayedStoreName}
          todaySales={todaySales}
          lowStockCount={lowStockCount}
          onLockTerminal={() => setIsTerminalLocked(true)}
          onOpenStaffModal={() => setShowStaffModal(true)}
          onNewSale={handleGlobalNewSale}
          onOpenCloudSync={isShopOwner ? () => setShowCloudSyncModal(true) : undefined}
          onOpenStockAlerts={() => setShowStockAlertModal(true)}
          cloudSyncStatus={cloudSyncStatus}
          onTriggerSync={syncPendingQueueToCloud}
          conflictCount={syncConflicts.length}
          onOpenConflictAssistant={() => setIsConflictModalOpen(true)}
          hideBottomNav={activeTab === 'pos' && isMobileSearchActive}
          groupBranches={canManageBranches ? groupBranches : []}
          activeBranchStoreId={effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
          activeStoreId={effectiveCloudStoreId || getActiveTenantStoreId()}
          lastSyncedTime={lastSyncedTime}
          onSwitchBranch={canManageBranches ? handleSwitchBranchStore : undefined}
          onOpenMultiBranch={canManageBranches ? () => setShowMultiBranchModal(true) : undefined}
          onManualRefresh={handleManualCloudRefresh}
          isManualRefreshing={isManualRefreshing}
          onOpenInstallModal={() => setShowInstallModal(true)}
          topDemoBanner={
            isClientDemoMode ? (
              <LiveClientDemoOverlay
                activeTab={activeTab}
                deviceFormat={deviceFormat}
                storeName={displayedStoreName}
                productsCount={products.length}
                transactionsCount={transactions.length}
                branchCount={Math.max(1, groupBranches.length)}
                isSignedInAccount={isAuthorizedCloudUser(firebaseUser)}
                onSelectTab={(tab) => setActiveTab(tab)}
                onToggleDeviceFormat={() => setDeviceFormat('computer')}
                onOpenBarcodePrinter={() => setShowPrintBarcodesModal(true)}
                onOpenMultiBranch={canManageBranches ? () => setShowMultiBranchModal(true) : undefined}
                onOpenBusinessCard={() => setShowBusinessCardModal(true)}
                onResetDemo={handleResetClientDemo}
                onExitDemo={handleExitClientDemo}
              />
            ) : undefined
          }
          topUpdateBanner={
            autoUpdating || isAppRefreshing || (updateAvailable && !updateBannerDismissed) ? (
              <AppUpdateBanner
                compact
                latestVersion={latestVersion}
                isRefreshing={isAppRefreshing}
                autoUpdating={autoUpdating}
                pendingQueueCount={pendingQueueCount}
                isBusy={isAppUpdateBusy}
                onRefreshNow={() => void triggerSafeRefresh()}
                onDismiss={dismissUpdate}
              />
            ) : undefined
          }
          quickToolsBar={
            <MobileQuickToolsBar
              placement="phoneFrame"
              hidden={shouldHideMobileQuickTools}
              activeTab={activeTab}
              onMakeSale={handleMobileMakeSaleBarClick}
              onNavigateTab={(tab) => {
                if (tab === 'contacts') {
                  setContactsNavIntent({
                    nonce: Date.now(),
                    tab: 'customers',
                    subView: 'directory',
                    customerFilter: 'all',
                    resetModals: true,
                  });
                }
                setActiveTab(tab);
              }}
              onOpenAiAssistant={() => setShowAiAssistantModal(true)}
              onOpenStoreManager={canManageBranches ? () => setShowStoreManagerModal(true) : undefined}
              activeStoreName={displayedStoreName}
              stores={canManageBranches ? stores : []}
              activeStoreId={activeStoreId}
              onSelectActiveStore={canManageBranches ? (id) => setActiveStoreId(id) : undefined}
              onUseCalcAmountInPos={(_amt) => {
                setActiveTab('pos');
              }}
              onOpenBarcodeScanner={handleMobileOpenBarcodeScanner}
              onScanManualBarcode={handleMobileManualBarcode}
              onOpenAiScanner={handleMobileOpenAiScanner}
              onApplyQuickDiscount={handleMobileApplyQuickDiscount}
              onClearQuickDiscount={handleMobileClearQuickDiscount}
              cartSummary={mobileCartSummary}
              canGiveDiscounts={hasWorkerPermission(currentUser, 'canGiveDiscounts')}
              currentUser={currentUser}
            />
          }
        >
          <ErrorBoundary
            resetKey={`${activeTab}:${workspaceRecoveryNonce}`}
            fallbackTitle="Workspace View Recovered"
            onError={() => {
              workspaceErrorActiveRef.current = true;
            }}
            onRecover={() => resetTransientSubViewsAndModals()}
            onGoHome={() => resetTransientSubViewsAndModals({ goHome: true })}
          >
            {renderActiveTabContent()}
          </ErrorBoundary>
        </PhoneDeviceFrame>

        {/* Modals in Phone Format Mode */}
        <CloudSyncModal
          isOpen={showCloudSyncModal}
          onClose={() => setShowCloudSyncModal(false)}
          products={products}
          allUsers={allUsers}
          transactions={transactions}
          customers={customers}
          suppliers={suppliers}
          expenses={expenses}
          cloudSyncStatus={cloudSyncStatus}
          lastSyncedTime={lastSyncedTime}
          isQuotaExceeded={isCloudQuotaExceeded}
          onTriggerSync={syncPendingQueueToCloud}
          conflictCount={syncConflicts.length}
          onOpenConflictAssistant={() => setIsConflictModalOpen(true)}
          onSyncCatalogComplete={() => {
            setCloudSyncStatus('synced');
            setLastSyncedTime(new Date().toLocaleTimeString());
          }}
          onSyncError={() =>
            setCloudSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error')
          }
          onPullFromCloud={() => handlePullFromCloud({ fullRebuild: false })}
          onFullResync={() => handlePullFromCloud({ fullRebuild: true })}
          onRepairResync={handleRepairFullResync}
          onSyncDelta={() => handleSyncDeltaFromCloud(true, { allowManual: true })}
          onRetryCloudSyncCheck={handleRetryQuotaCloudCheck}
          onEmergencyRestore={handleRestoreEmergencyBackup}
          masterPin={masterPin}
          requirePinOnStartup={requirePinOnStartup}
          onLockNow={() => setIsTerminalLocked(true)}
          recoveryEmail={ownerRecoveryEmail}
          emergencyKey={emergencyRecoveryKey}
          firebaseUser={firebaseUser}
          activeStoreId={effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
          activeStoreName={displayedStoreName}
          isSuperAdmin={isSuperAdmin}
          isShopOwner={isShopOwner}
          currentUser={currentUser}
        />

        <SubscriptionPlansModal
          isOpen={showPlansModal}
          onClose={() => {
            setShowPlansModal(false);
            setPlansTargetBranch(null);
          }}
          isExpiredLock={false}
          isOwnerAccount={isOwnerAccount}
          storeId={resolvedPlanBranchProfile?.id || effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
          storeProfile={resolvedPlanBranchProfile}
          primaryProfile={storeProfile}
          groupBranches={groupBranches}
          onSwitchBranch={handleSwitchBranchStore}
          onSubscriptionUpdated={handleSubscriptionProfileUpdated}
          onOpenAiAssistant={() => setShowAiAssistantModal(true)}
        />

        {isSuperAdmin && (
          <SuperAdminSubscribersModal
            isOpen={showSuperAdminModal}
            onClose={() => setShowSuperAdminModal(false)}
          />
        )}

        <SuggestFeatureModal
          isOpen={showSuggestFeatureModal}
          onClose={() => setShowSuggestFeatureModal(false)}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          defaultPhone={storeProfile?.phone || currentUser?.phone || ''}
          defaultContactName={currentUser?.name || ''}
          isCloudSignedIn={isAuthorizedCloudUser(firebaseUser)}
          activeStoreId={effectiveCloudStoreId || primaryCloudStoreId || undefined}
        />

        <ConflictResolutionModal
          isOpen={isConflictModalOpen && syncConflicts.length > 0}
          conflicts={syncConflicts}
          onResolveConflict={handleResolveSyncConflict}
          onResolveAllConflicts={handleResolveAllSyncConflicts}
          onClose={() => setIsConflictModalOpen(false)}
        />

        <PinLoginModal
          isOpen={isTerminalLocked}
          users={allUsers}
          currentUser={null}
          initialTargetUser={pinModalTargetUser}
          onLoginSuccess={handleLoginSuccess}
          onClose={() => {
            setPinModalTargetUser(null);
            if (!requirePinOnStartup) {
              setIsTerminalLocked(false);
            }
          }}
          isMandatory={requirePinOnStartup}
          masterPin={masterPin}
          biometricUnlockEnabled={biometricUnlockEnabled}
          storeName={displayedStoreName}
          recoveryEmail={ownerRecoveryEmail}
          emergencyKey={emergencyRecoveryKey}
          onResetAdminPin={handleResetAdminPin}
          onResetMasterPin={handleUpdateMasterPin}
          authenticatedOwnerEmail={
            firebaseUser?.emailVerified &&
            (isSuperAdminEmail(firebaseUser.email) || isOwnerAccount)
              ? firebaseUser.email || ''
              : ''
          }
        />

        <StaffManagementModal
          isOpen={showStaffModal}
          onClose={() => setShowStaffModal(false)}
          users={allUsers}
          currentUser={currentUser}
          onAddUser={handleAddUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
        />

        <InstallPwaModal
          isOpen={showInstallModal}
          onClose={() => setShowInstallModal(false)}
        />

        {/* Daily Automatic Email Backup Modal (Phone Format Mode) */}
        <DailyEmailBackupModal
          isOpen={showDailyEmailBackupModal}
          onClose={() => setShowDailyEmailBackupModal(false)}
          products={products}
          transactions={transactions}
          customers={customers}
          suppliers={suppliers}
          expenses={expenses}
          cashTransactions={cashTransactions}
          allUsers={allUsers}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          accountEmail={firebaseUser?.email || storeProfile?.ownerEmail || cachedCloudSession?.email || ''}
          confirmedBackupEmail={storeProfile?.backupEmail || ''}
          backupEmailConfirmed={Boolean(storeProfile?.backupEmailConfirmed)}
          onConfirmBackupEmail={handleConfirmBackupEmail}
          onNotification={(msg, type) => setBackupBanner({ message: msg, type })}
        />

        {/* Multi-Store Branch Outlets & Inter-Store Stock Transfer Manager Modal (Phone Format Mode) */}
        <StoreManagerModal
          isOpen={showStoreManagerModal}
          onClose={() => setShowStoreManagerModal(false)}
          stores={stores}
          products={products}
          stockTransfers={stockTransfers}
          onAddStore={handleAddStore}
          onUpdateStore={handleUpdateStore}
          onDeleteStore={handleDeleteStore}
          onResetDemoStores={handleResetDemoStores}
          activeStoreId={activeStoreId}
          onSelectActiveStore={(id) => {
            setActiveStoreId(id);
            setShowStoreManagerModal(false);
          }}
          onTransferStock={handleTransferStock}
          onUpdateTransferStatus={handleUpdateTransferStatus}
          isShopOwner={isShopOwner}
          isSuperAdmin={isSuperAdmin}
        />

        {/* Category & Subcategory Management Modal (Phone Format Mode) */}
        <CategoryManagerModal
          isOpen={showCategoryManagerModal}
          onClose={() => setShowCategoryManagerModal(false)}
          categories={categories}
          products={products}
          onAddCategory={handleAddCategory}
          onEditCategory={handleEditCategory}
          onDeleteCategory={handleDeleteCategory}
          onAddSubcategory={handleAddSubcategory}
          onEditSubcategory={handleEditSubcategory}
          onDeleteSubcategory={handleDeleteSubcategory}
        />

        {/* Expense Categories Management Modal (Phone Format Mode) */}
        <ExpenseCategoryManagerModal
          isOpen={showExpenseCategoryManagerModal}
          onClose={() => setShowExpenseCategoryManagerModal(false)}
          categories={storeExpenseCategories}
          expenses={expenses}
          onAddCategory={handleAddExpenseCategory}
          onRenameCategory={handleRenameExpenseCategory}
          onDeleteCategory={handleDeleteExpenseCategory}
          onRestoreDefaults={handleRestoreDefaultExpenseCategories}
        />

        {/* Stock Alert & Daily Digest Email Notification Center Modal (Phone Format Mode) */}
        <StockAlertNotificationModal
          isOpen={showStockAlertModal}
          onClose={() => setShowStockAlertModal(false)}
          products={products}
          defaultLowStockThreshold={defaultLowStockThreshold}
          enableRestockAlerts={enableRestockAlerts}
          onRestockClick={(p) => {
            setShowStockAlertModal(false);
            setActiveTab('inventory');
            setSelectedHistoryProduct(p);
            setShowHistoryModal(true);
          }}
          onViewInventoryProduct={() => {
            setShowStockAlertModal(false);
            setActiveTab('inventory');
            setInventoryLowStockOnly(true);
          }}
        />

        {/* Batch Barcode Label Printer Utility Modal (Phone Format Mode) */}
        <PrintBarcodesUtilityModal
          isOpen={showPrintBarcodesModal}
          onClose={() => setShowPrintBarcodesModal(false)}
          scanLogs={scanLogs}
          products={products}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          preferredFormatId={storeProfile?.preferredLabelSizeId}
          onSelectFormatId={handleSelectPreferredLabelSize}
        />

        {/* AI Worker Assistant Modal (Phone Format Mode) */}
        <AIAssistantModal
          isOpen={showAiAssistantModal}
          onClose={() => setShowAiAssistantModal(false)}
          activeStoreName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          workerRole={currentUser.role}
          activeTab={activeTab}
          lowStockCount={lowStockCount}
          totalProductsCount={products.length}
          totalSalesToday={isShopOwner ? todaySales : 0}
          pendingSyncCount={getPendingSyncCount()}
          products={products}
          transactions={isShopOwner ? transactions : []}
          onOpenPredictiveRestock={() => {
            setActiveTab('inventory');
          }}
          onNavigateAction={handleAiQuickNavigate}
        />

        {/* Push-Style Low Stock Alert Notification (Phone Format Mode) */}
        <LowStockPushNotification
          alerts={lowStockPushAlerts}
          onDismiss={(id) => setLowStockPushAlerts((prev) => prev.filter((a) => a.id !== id))}
          onDismissAll={() => setLowStockPushAlerts([])}
          onViewInventory={() => {
            setActiveTab('inventory');
            setInventoryLowStockOnly(true);
          }}
          onOpenStockDigest={() => setShowStockAlertModal(true)}
        />

        {/* Live Sale & Edit/Delete Protection Alert Banner (Phone Mode) */}
        {activityAlertBanner && (
          <div
            className={`fixed top-16 left-1/2 -translate-x-1/2 z-[265] w-[calc(100%-2rem)] max-w-md rounded-2xl p-3.5 shadow-2xl border flex items-start gap-3 text-xs ${
              activityAlertBanner.severity === 'danger'
                ? 'bg-rose-950/95 border-rose-500/60 text-rose-100'
                : activityAlertBanner.severity === 'warning'
                ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
                : 'bg-slate-900/95 border-emerald-500/50 text-emerald-100'
            }`}
          >
            <div className="flex-1 min-w-0">
              <div className="font-extrabold">{activityAlertBanner.title}</div>
              <div className="text-[11px] opacity-90 mt-0.5">{activityAlertBanner.message}</div>
              {activityAlertBanner.actionLabel && activityAlertBanner.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    const fn = activityAlertBanner.onAction;
                    setActivityAlertBanner(null);
                    fn?.();
                  }}
                  className="mt-2 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm"
                >
                  <Lock className="w-3 h-3" />
                  <span>{activityAlertBanner.actionLabel}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActivityAlertBanner(null)}
              className="p-1 rounded-lg hover:bg-black/25 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <ShopQrShareModal
          isOpen={showShopQrModal}
          onClose={() => setShowShopQrModal(false)}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          storeId={resolvedSettingsStoreId}
          referralCode={storeProfile?.referralCode}
        />

        <DigitalBusinessCardModal
          isOpen={showBusinessCardModal}
          onClose={() => setShowBusinessCardModal(false)}
          storeName={displayedStoreName}
          storeId={resolvedSettingsStoreId}
          currentUser={currentUser}
          storeProfile={storeProfile}
          onSaveCard={handleSaveBusinessCard}
        />

        <MultiBranchUpgradeModal
          isOpen={showMultiBranchModal}
          onClose={() => setShowMultiBranchModal(false)}
          primaryStoreId={primaryCloudStoreId || (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '')}
          activeBranchStoreId={effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
          primaryProfile={storeProfile}
          groupBranches={groupBranches}
          activeStoreName={displayedStoreName}
          allUsers={allUsers}
          products={products}
          transactions={transactions}
          expenses={expenses}
          salaryPayouts={salaryPayouts}
          commissionPayouts={commissionPayouts}
          onUpgradeToMultiBranch={handleUpgradeToMultiBranch}
          onCreateBranch={handleCreateBranchInGroup}
          onSwitchBranch={handleSwitchBranchStore}
          onSyncCrossBranchStaff={handleSyncCrossBranchStaff}
          isOwnerAccount={isOwnerAccount}
          isSuperAdmin={isSuperAdmin}
          onOpenPlansPricing={(targetBranch) => {
            setPlansTargetBranch(targetBranch || activeBranchProfile || storeProfile);
            setShowPlansModal(true);
          }}
        />

        <DailyEndOfDaySummaryModal
          isOpen={isShopOwner && show9PmSummaryModal}
          onClose={() => setShow9PmSummaryModal(false)}
          onDismissForToday={() => {
            const now = new Date();
            const key = `rofani_9pm_dismissed_${resolvedSettingsStoreId}_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            safeSetJSON(key, true);
            setShow9PmSummaryModal(false);
          }}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
          transactions={isShopOwner ? transactions : []}
          expenses={isShopOwner ? expenses : []}
          restockRecords={restockRecords}
          canViewProfit={isShopOwner && canViewGrossProfit(currentUser)}
        />

        {/* Referral Reward / Welcome Toast (Phone Mode) */}
        {referralRewardToast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[260] w-[calc(100%-2rem)] max-w-md bg-slate-900 border border-amber-400/60 text-slate-100 rounded-2xl p-4 shadow-2xl flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Gift className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0 text-xs">
              <p className="font-extrabold text-white leading-snug">{referralRewardToast.message}</p>
              {referralRewardToast.subtext && (
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{referralRewardToast.subtext}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setReferralRewardToast(null);
                  setShowPlansModal(true);
                }}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                View My License &amp; Referral Code →
              </button>
            </div>
            <button
              type="button"
              onClick={() => setReferralRewardToast(null)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Role Authorization Modal for Sensitive Operations in Phone Mode */}
        <RoleAuthorizationModal request={roleAuthRequest} />
        {/* Automatic Camera Authorization on App Launch */}
        <CameraStartupPrompt />
      </div>
      </CurrencyProvider>
      </LanguageProvider>
    );
  }

  return (
    <LanguageProvider
      storeId={resolvedSettingsStoreId}
      remoteLanguage={remoteStoreLanguage}
      onPersistLanguage={handlePersistStoreLanguage}
    >
      <CurrencyProvider
        storeId={resolvedSettingsStoreId}
        currency={activeCurrency}
        onPersistCurrency={handlePersistStoreCurrency}
      >
    <div className={`flex min-h-dvh h-dvh w-full overflow-hidden font-sans print-unlock-overflow ${themeContainerClass} ${fontScaleClass}`}>
      {/* Mobile Drawer Overlay Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="print:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden cursor-pointer"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar: Clean SaaS Navigation */}
      {(() => {
        const showSidebarLabels = !isSidebarCollapsed || isMobileMenuOpen;
        const pendingPurchaseOrdersCount = purchaseOrders.filter((p) => p.status === 'Pending').length;
        const pendingOnlineOrdersCount = onlineOrders.filter((o) => o.orderStatus === 'Pending').length;
        const creditCustomersCount = customers.filter((c) => (c.currentBalanceDue || 0) > 0).length;
        const isCloudLive =
          !isCloudQuotaExceeded &&
          cloudSyncStatus !== 'offline' &&
          cloudSyncStatus !== 'quota_exceeded' &&
          cloudSyncStatus !== 'error';

        const navRowClass = (isActive: boolean) =>
          `w-full flex items-center ${
            showSidebarLabels ? 'justify-between px-2.5' : 'justify-center px-2'
          } py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
            isActive
              ? 'bg-blue-600 text-white font-semibold shadow-sm'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`;

        const countBadgeClass = (isActive: boolean, tone: 'rose' | 'amber' | 'neutral') => {
          if (isActive) {
            return 'ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums bg-white/20 text-white';
          }
          if (tone === 'rose') {
            return 'ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums bg-rose-500/90 text-white';
          }
          if (tone === 'amber') {
            return 'ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums bg-amber-500 text-slate-950';
          }
          return 'ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold font-mono tabular-nums bg-slate-800 text-slate-300 border border-slate-700/80';
        };

        const sectionHeaderClass =
          'px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 select-none';

        const canPosTab = hasTabPermission(currentUser, 'pos');
        const canMySalesTab =
          isShopOwner ||
          canViewOwnSalesPermission(currentUser) ||
          canViewTodayShiftTotalPermission(currentUser) ||
          canViewAllSalesPermission(currentUser);
        const canInventoryTab = hasTabPermission(currentUser, 'inventory');
        const canPurchasingTab = hasTabPermission(currentUser, 'purchasing');
        const canStocktakeTab = hasTabPermission(currentUser, 'stocktake');
        const canOnlineOrdersTab = hasTabPermission(currentUser, 'onlineorders');
        const hasOperationsSection =
          canPosTab || canMySalesTab || canInventoryTab || canPurchasingTab || canStocktakeTab || canOnlineOrdersTab;

        const canCashMgmtTab = isShopOwner || canViewBankAndTillStatementPermission(currentUser);
        const canExpensesTab = isShopOwner || canManageExpensesPermission(currentUser);
        const canAttendanceTab = hasTabPermission(currentUser, 'attendance') || canManageStaff(currentUser);
        const canContactsTab = hasTabPermission(currentUser, 'contacts');
        const canReportsTab =
          isShopOwner ||
          canViewFinancialReportsPermission(currentUser) ||
          canViewAllSalesPermission(currentUser);
        const canAuditLogsTab = hasTabPermission(currentUser, 'auditlogs');
        const hasFinanceSection =
          canCashMgmtTab || canExpensesTab || canAttendanceTab || canContactsTab || canReportsTab || canAuditLogsTab;

        const canOnlineStoreTab = hasTabPermission(currentUser, 'onlinestore');
        const canSettingsTab = isShopOwner && hasTabPermission(currentUser, 'settings');

        return (
          <nav
            className={`print:hidden bg-slate-900 flex flex-col border-r border-slate-800 text-slate-300 shrink-0 transition-all duration-300 z-50 ${
              isSidebarCollapsed ? 'lg:w-16' : 'lg:w-64'
            } ${
              isMobileMenuOpen
                ? 'fixed inset-y-0 left-0 w-72 shadow-2xl flex'
                : 'hidden lg:flex'
            }`}
          >
            {/* Top Brand Header */}
            <div className="px-3.5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
              {showSidebarLabels && (
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-extrabold text-sm text-white shadow-md shadow-blue-600/25 shrink-0">
                    R
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-extrabold text-white tracking-wide block leading-tight truncate">
                      Rofani POS
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono block truncate">
                      {(() => {
                        const activeName = stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || '';
                        return activeName && !isLegacyRofaniStoreBrand(activeName)
                          ? activeName
                          : 'RETAIL & WHOLESALE';
                      })()}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-1 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                  title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar for Full View'}
                  className="hidden lg:flex p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  {isSidebarCollapsed ? <PanelLeft className="w-4 h-4 text-sky-400" /> : <PanelLeftClose className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  title="Close Menu"
                  aria-label="Close Menu"
                  className="lg:hidden p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Actions: + New Sale & Print QR Labels */}
            <div className="px-2.5 py-2.5 border-b border-slate-800/90">
              {!showSidebarLabels ? (
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    id="btn-sidebar-new-sale"
                    onClick={handleGlobalNewSale}
                    title="New Sale"
                    className="w-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold rounded-lg shadow-sm transition flex items-center justify-center p-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    id="btn-sidebar-print-barcodes"
                    onClick={() => {
                      setShowPrintBarcodesModal(true);
                      setIsMobileMenuOpen(false);
                    }}
                    title="Print QR Labels"
                    className="w-full bg-slate-800 hover:bg-slate-700 active:scale-95 text-sky-400 hover:text-white rounded-lg border border-slate-700/80 transition flex items-center justify-center p-2 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    id="btn-sidebar-new-sale"
                    onClick={handleGlobalNewSale}
                    title="Create New POS Sale"
                    className="flex-1 min-w-0 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold rounded-lg shadow-sm transition flex items-center justify-center gap-1 py-2 px-2 text-xs whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('header.newSale')}</span>
                  </button>
                  <button
                    type="button"
                    id="btn-sidebar-print-barcodes"
                    onClick={() => {
                      setShowPrintBarcodesModal(true);
                      setIsMobileMenuOpen(false);
                    }}
                    title="Batch print QR labels from scan history & catalog"
                    className="shrink-0 bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-slate-200 hover:text-white font-semibold rounded-lg border border-slate-700/80 transition flex items-center gap-1.5 py-2 px-2.5 text-xs whitespace-nowrap cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                    <span>Print QR Labels</span>
                  </button>
                </div>
              )}
            </div>

            {/* Grouped Navigation Sections */}
            <div className="flex-1 py-3 px-2 space-y-4 overflow-y-auto">
              {/* SECTION 1: OPERATIONS */}
              {hasOperationsSection && (
              <div>
                {showSidebarLabels && <div className={sectionHeaderClass}>OPERATIONS</div>}
                <div className="space-y-0.5">
                  {canPosTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('pos');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.pos')}
                      className={navRowClass(activeTab === 'pos')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ShoppingBag className={`w-4 h-4 shrink-0 ${activeTab === 'pos' ? 'text-white' : 'text-slate-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.pos')}</span>}
                      </span>
                    </button>
                  )}

                  {canMySalesTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('mysales');
                        setIsMobileMenuOpen(false);
                      }}
                      title="My Sales & Receipts"
                      className={navRowClass(activeTab === 'mysales')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Receipt className={`w-4 h-4 shrink-0 ${activeTab === 'mysales' ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">My Sales</span>}
                      </span>
                    </button>
                  )}

                  {canInventoryTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('inventory');
                        setInventoryLowStockOnly(false);
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.inventory')}
                      className={navRowClass(activeTab === 'inventory')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Package className={`w-4 h-4 shrink-0 ${activeTab === 'inventory' ? 'text-white' : 'text-slate-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.inventory')}</span>}
                      </span>
                      {showSidebarLabels && lowStockCount > 0 && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveTab('inventory');
                            setInventoryLowStockOnly(true);
                            setIsMobileMenuOpen(false);
                          }}
                          className={countBadgeClass(activeTab === 'inventory', 'rose')}
                          title="View low stock items"
                        >
                          {lowStockCount}
                        </span>
                      )}
                    </button>
                  )}

                  {canPurchasingTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('purchasing');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.purchasing')}
                      className={navRowClass(activeTab === 'purchasing')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Truck className={`w-4 h-4 shrink-0 ${activeTab === 'purchasing' ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.purchasing')}</span>}
                      </span>
                      {showSidebarLabels && pendingPurchaseOrdersCount > 0 && (
                        <span className={countBadgeClass(activeTab === 'purchasing', 'amber')}>
                          {pendingPurchaseOrdersCount}
                        </span>
                      )}
                    </button>
                  )}

                  {canStocktakeTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('stocktake');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.stocktake')}
                      className={navRowClass(activeTab === 'stocktake')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ClipboardList className={`w-4 h-4 shrink-0 ${activeTab === 'stocktake' ? 'text-white' : 'text-slate-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.stocktake')}</span>}
                      </span>
                    </button>
                  )}

                  {canOnlineOrdersTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('onlineorders');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.ordersDeals')}
                      className={navRowClass(activeTab === 'onlineorders')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Tag className={`w-4 h-4 shrink-0 ${activeTab === 'onlineorders' ? 'text-white' : 'text-amber-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.ordersDeals')}</span>}
                      </span>
                      {showSidebarLabels && pendingOnlineOrdersCount > 0 && (
                        <span className={countBadgeClass(activeTab === 'onlineorders', 'amber')}>
                          {pendingOnlineOrdersCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
              )}

              {/* SECTION 2: FINANCE, STAFF & REPORTS */}
              {hasFinanceSection && (
              <div className="pt-3 border-t border-slate-800/70">
                {showSidebarLabels && <div className={sectionHeaderClass}>FINANCE, STAFF &amp; REPORTS</div>}
                <div className="space-y-0.5">
                  {canCashMgmtTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('cashmanagement');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.cashInOut')}
                      className={navRowClass(activeTab === 'cashmanagement')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Landmark className={`w-4 h-4 shrink-0 ${activeTab === 'cashmanagement' ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.cashInOut')}</span>}
                      </span>
                    </button>
                  )}

                  {canCashMgmtTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('cashinhand');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.cashInHand')}
                      className={navRowClass(activeTab === 'cashinhand')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Wallet className={`w-4 h-4 shrink-0 ${activeTab === 'cashinhand' ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.cashInHand')}</span>}
                      </span>
                    </button>
                  )}

                  {canCashMgmtTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('bankaccounts');
                        setIsMobileMenuOpen(false);
                      }}
                      title="Bank Accounts"
                      className={navRowClass(activeTab === 'bankaccounts')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Building2 className={`w-4 h-4 shrink-0 ${activeTab === 'bankaccounts' ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Bank Accounts</span>}
                      </span>
                    </button>
                  )}

                  {canExpensesTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('expenses');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.expenses')}
                      className={navRowClass(activeTab === 'expenses')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <DollarSign className={`w-4 h-4 shrink-0 ${activeTab === 'expenses' ? 'text-white' : 'text-slate-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.expenses')}</span>}
                      </span>
                    </button>
                  )}

                  {canAttendanceTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('attendance');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.workersLoans')}
                      className={navRowClass(activeTab === 'attendance')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <UserCheck className={`w-4 h-4 shrink-0 ${activeTab === 'attendance' ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.workersLoans')}</span>}
                      </span>
                    </button>
                  )}

                  {canContactsTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setContactsNavIntent({
                          nonce: Date.now(),
                          tab: 'customers',
                          subView: 'directory',
                          customerFilter: 'all',
                          resetModals: true,
                        });
                        setActiveTab('contacts');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.contacts')}
                      className={navRowClass(activeTab === 'contacts')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Users className={`w-4 h-4 shrink-0 ${activeTab === 'contacts' ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.contacts')}</span>}
                      </span>
                      {showSidebarLabels && creditCustomersCount > 0 && (
                        <span className={countBadgeClass(activeTab === 'contacts', 'rose')} title="Customers with unpaid balances">
                          {creditCustomersCount}
                        </span>
                      )}
                    </button>
                  )}

                  {canReportsTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('reports');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.reports')}
                      className={navRowClass(activeTab === 'reports')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <FileText className={`w-4 h-4 shrink-0 ${activeTab === 'reports' ? 'text-white' : 'text-slate-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.reports')}</span>}
                      </span>
                    </button>
                  )}

                  {canAuditLogsTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('auditlogs');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.auditTrail')}
                      className={navRowClass(activeTab === 'auditlogs')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ShieldAlert className={`w-4 h-4 shrink-0 ${activeTab === 'auditlogs' ? 'text-white' : 'text-purple-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.auditTrail')}</span>}
                      </span>
                      {showSidebarLabels && auditLogs.length > 0 && (
                        <span className={countBadgeClass(activeTab === 'auditlogs', 'neutral')}>
                          {auditLogs.length}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
              )}

              {/* SECTION 3: STOREFRONT, AI & GROWTH */}
              <div className="pt-3 border-t border-slate-800/70">
                {showSidebarLabels && <div className={sectionHeaderClass}>STOREFRONT, AI &amp; GROWTH</div>}
                <div className="space-y-0.5">
                  {canOnlineStoreTab && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('onlinestore');
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.onlineStore')}
                      className={navRowClass(activeTab === 'onlinestore')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Globe className={`w-4 h-4 shrink-0 ${activeTab === 'onlinestore' ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.onlineStore')}</span>}
                      </span>
                    </button>
                  )}

                  {canManageBranches && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowStoreManagerModal(true);
                        setIsMobileMenuOpen(false);
                      }}
                      title={t('sidebar.multiStore')}
                      className={navRowClass(showStoreManagerModal)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Building2 className={`w-4 h-4 shrink-0 ${showStoreManagerModal ? 'text-white' : 'text-indigo-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.multiStore')}</span>}
                      </span>
                      {showSidebarLabels && stores.length > 0 && (
                        <span className={countBadgeClass(showStoreManagerModal, 'neutral')}>
                          {stores.length}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowAiAssistantModal(true);
                      setIsMobileMenuOpen(false);
                    }}
                    title="AI Worker Co-Pilot"
                    className={navRowClass(showAiAssistantModal)}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Sparkles className={`w-4 h-4 shrink-0 ${showAiAssistantModal ? 'text-white' : 'text-amber-400'}`} />
                      {showSidebarLabels && <span className="truncate whitespace-nowrap">AI Worker Co-Pilot</span>}
                    </span>
                  </button>

                  {isShopOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('menu');
                        setIsMobileMenuOpen(false);
                      }}
                      title="Share & Menu Hub"
                      className={navRowClass(activeTab === 'menu')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Share2 className={`w-4 h-4 shrink-0 ${activeTab === 'menu' ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Share &amp; Menu Hub</span>}
                      </span>
                    </button>
                  )}

                  {isShopOwner && (
                    <button
                      type="button"
                      id="btn-sidebar-client-demo"
                      onClick={() => {
                        if (isClientDemoMode) {
                          handleExitClientDemo();
                        } else {
                          handleStartClientDemo();
                        }
                        setIsMobileMenuOpen(false);
                      }}
                      title={
                        isClientDemoMode
                          ? 'Exit Live Client Demo Sandbox'
                          : 'Launch isolated Live Client Demo for prospective customers'
                      }
                      className={navRowClass(isClientDemoMode)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Play className={`w-4 h-4 shrink-0 ${isClientDemoMode ? 'text-white' : 'text-emerald-400'}`} />
                        {showSidebarLabels && (
                          <span className="truncate whitespace-nowrap">
                            {isClientDemoMode ? 'Exit Client Demo' : 'Live Client Demo'}
                          </span>
                        )}
                      </span>
                      {showSidebarLabels && isClientDemoMode && (
                        <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                          Active
                        </span>
                      )}
                    </button>
                  )}

                  {isShopOwner && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBulkSmsModal(true);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Bulk Customer SMS & Promo"
                        className={navRowClass(showBulkSmsModal)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Send className={`w-4 h-4 shrink-0 ${showBulkSmsModal ? 'text-white' : 'text-sky-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Bulk Customer SMS</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowWhatsAppTemplatesModal(true);
                          setIsMobileMenuOpen(false);
                        }}
                        title="WhatsApp Share Templates"
                        className={navRowClass(showWhatsAppTemplatesModal)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <MessageCircle className={`w-4 h-4 shrink-0 ${showWhatsAppTemplatesModal ? 'text-white' : 'text-emerald-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">WhatsApp Templates</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowShopQrModal(true);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Shop QR & Share Link"
                        className={navRowClass(showShopQrModal)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <QrCode className={`w-4 h-4 shrink-0 ${showShopQrModal ? 'text-white' : 'text-sky-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Shop QR &amp; Share</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowBusinessCardModal(true);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Digital Business Card"
                        className={navRowClass(showBusinessCardModal)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <CreditCard className={`w-4 h-4 shrink-0 ${showBusinessCardModal ? 'text-white' : 'text-emerald-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Digital Business Card</span>}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowDrawerCalculatorModal(true);
                      setIsMobileMenuOpen(false);
                    }}
                    title="Calculator & Tools"
                    className={navRowClass(showDrawerCalculatorModal)}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Calculator className={`w-4 h-4 shrink-0 ${showDrawerCalculatorModal ? 'text-white' : 'text-sky-400'}`} />
                      {showSidebarLabels && <span className="truncate whitespace-nowrap">Calculator &amp; Tools</span>}
                    </span>
                  </button>

                  {isShopOwner && (
                    <button
                      type="button"
                      id="btn-sidebar-suggest-feature"
                      onClick={() => {
                        setShowSuggestFeatureModal(true);
                        setIsMobileMenuOpen(false);
                      }}
                      title="Suggest a Feature"
                      className={navRowClass(showSuggestFeatureModal)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Lightbulb className={`w-4 h-4 shrink-0 ${showSuggestFeatureModal ? 'text-white' : 'text-amber-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Suggest a Feature</span>}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* SECTION 4: SYSTEM & ACCOUNT */}
              <div className="pt-3 border-t border-slate-800/70">
                {showSidebarLabels && <div className={sectionHeaderClass}>SYSTEM &amp; ACCOUNT</div>}
                <div className="space-y-0.5">
                  {canSettingsTab && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('settings');
                          setIsMobileMenuOpen(false);
                        }}
                        title={t('sidebar.dataSettings')}
                        className={navRowClass(activeTab === 'settings')}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Database className={`w-4 h-4 shrink-0 ${activeTab === 'settings' ? 'text-white' : 'text-slate-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">{t('sidebar.dataSettings')}</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('settings');
                          setOpenStorageAnalyzerSignal((n) => n + 1);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Store Storage Analyzer"
                        className={navRowClass(false)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <HardDrive className="w-4 h-4 shrink-0 text-emerald-400" />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Store Storage Analyzer</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const payload = buildCompleteStoreBackupPayload({
                              storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
                              accountEmail: firebaseUser?.email || storeProfile?.ownerEmail || cachedCloudSession?.email || '',
                              storeName: displayedStoreName,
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
                              bankAccounts,
                              onlineOrders,
                              offers,
                              stockAudits,
                              badStockRecords,
                              workerLoans,
                              financingFacilities,
                            });
                            const fileName = getStoreBackupFileName(displayedStoreName);
                            triggerBrowserDownload(JSON.stringify(payload, null, 2), fileName);
                            recordLastBackupMeta({
                              timestamp: new Date().toISOString(),
                              method: 'local_download',
                              fileName,
                              productsCount: products.length,
                              categoriesCount: categories.length,
                              salesCount: transactions.length,
                              customersCount: customers.length,
                              storeId: effectiveCloudStoreId || getActiveTenantStoreId(),
                              storeName: displayedStoreName,
                            });
                            setBackupBanner({
                              message: `Saved ${fileName} backup to your device.`,
                              type: 'success',
                            });
                          } catch (err) {
                            setBackupBanner({
                              message: err instanceof Error ? err.message : 'Failed to create device backup.',
                              type: 'error',
                            });
                          }
                          setIsMobileMenuOpen(false);
                        }}
                        title="Backup to Phone (.JSON)"
                        className={navRowClass(false)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <HardDriveDownload className="w-4 h-4 shrink-0 text-emerald-400" />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Backup to Phone (.JSON)</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowDailyEmailBackupModal(true);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Backup to Email"
                        className={navRowClass(showDailyEmailBackupModal)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Mail className={`w-4 h-4 shrink-0 ${showDailyEmailBackupModal ? 'text-white' : 'text-sky-400'}`} />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Backup to Email</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('settings');
                          setOpenZeroResetSignal((n) => n + 1);
                          setIsMobileMenuOpen(false);
                        }}
                        title="Zero Transactions & Reset Stock (0)"
                        className={navRowClass(false)}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <RotateCcw className="w-4 h-4 shrink-0 text-rose-400" />
                          {showSidebarLabels && <span className="truncate whitespace-nowrap">Zero Sales &amp; Stock</span>}
                        </span>
                      </button>
                    </>
                  )}

                  {isShopOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowCloudSyncModal(true);
                        setIsMobileMenuOpen(false);
                      }}
                      title="Cloud Sync & Share"
                      className={navRowClass(showCloudSyncModal)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Cloud className={`w-4 h-4 shrink-0 ${showCloudSyncModal ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Cloud Sync &amp; Share</span>}
                      </span>
                      {showSidebarLabels && (
                        <span
                          className={`ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 ${
                            showCloudSyncModal
                              ? 'bg-white/20 text-white'
                              : isCloudLive
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {isCloudLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                          {isCloudLive ? 'Live' : 'Local'}
                        </span>
                      )}
                    </button>
                  )}

                  {isShopOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlansModal(true);
                        setIsMobileMenuOpen(false);
                      }}
                      title="Plans & Pricing"
                      className={navRowClass(showPlansModal)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Award className={`w-4 h-4 shrink-0 ${showPlansModal ? 'text-white' : 'text-amber-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Plans &amp; Pricing</span>}
                      </span>
                    </button>
                  )}

                  {isSuperAdmin && (
                    <button
                      type="button"
                      id="btn-sidebar-super-admin"
                      onClick={() => {
                        setShowSuperAdminModal(true);
                        setIsMobileMenuOpen(false);
                      }}
                      title="Manage Subscribers"
                      className={navRowClass(showSuperAdminModal)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ShieldCheck className={`w-4 h-4 shrink-0 ${showSuperAdminModal ? 'text-white' : 'text-sky-400'}`} />
                        {showSidebarLabels && <span className="truncate whitespace-nowrap">Manage Subscribers</span>}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    id="btn-sidebar-about-us"
                    onClick={() => {
                      setActiveTab('about');
                      setIsMobileMenuOpen(false);
                    }}
                    title="About Us"
                    className={navRowClass(activeTab === 'about')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Info className={`w-4 h-4 shrink-0 ${activeTab === 'about' ? 'text-white' : 'text-orange-400'}`} />
                      {showSidebarLabels && <span className="truncate whitespace-nowrap">About Us</span>}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom-Anchored Mode & Account Actions */}
            <div className="px-2 py-2 border-t border-slate-800 space-y-0.5 bg-slate-900">
              <button
                type="button"
                id="btn-sidebar-switch-to-mobile"
                onClick={() => {
                  setDeviceFormat('phone');
                  setIsMobileMenuOpen(false);
                }}
                title="Switch to Mobile Phone View"
                className={navRowClass(false)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Smartphone className="w-4 h-4 shrink-0 text-sky-400" />
                  {showSidebarLabels && <span className="truncate whitespace-nowrap">Mobile Phone View</span>}
                </span>
              </button>

              {(firebaseUser || staffPinSession) && (
                <button
                  type="button"
                  onClick={performFullSignOut}
                  title={firebaseUser?.email ? `Sign Out (${firebaseUser.email})` : 'Sign Out'}
                  className={`w-full flex items-center ${
                    showSidebarLabels ? 'justify-between px-2.5' : 'justify-center px-2'
                  } py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 text-slate-300 hover:bg-rose-950/60 hover:text-rose-200 cursor-pointer`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <LogOut className="w-4 h-4 shrink-0 text-rose-400" />
                    {showSidebarLabels && <span className="truncate whitespace-nowrap">Sign Out</span>}
                  </span>
                </button>
              )}
            </div>

            {/* User Account / Role Switcher Footer */}
            <div className="p-2.5 border-t border-slate-800 relative">
              <button
                type="button"
                onClick={() => setShowRoleSwitcher(!showRoleSwitcher)}
                title={`${currentUser.name} (${currentUser.role})`}
                className={`w-full flex items-center ${
                  showSidebarLabels ? 'justify-between p-2' : 'justify-center p-1.5'
                } bg-slate-800/60 hover:bg-slate-800 rounded-xl border border-slate-700/60 transition text-left cursor-pointer`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-blue-600/30 text-blue-300 flex items-center justify-center text-xs font-bold border border-blue-500/40 shrink-0">
                    {getUserInitials(currentUser.name)}
                  </div>
                  {showSidebarLabels && (
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
                        {currentUser.role}
                      </p>
                    </div>
                  )}
                </div>
                {showSidebarLabels && <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
              </button>

              {/* Role selection menu dropdown */}
              {showRoleSwitcher && (
                <div className="absolute bottom-16 left-3 right-3 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 space-y-1 text-xs z-50">
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                    Switch Staff Role
                  </div>
                  {allUsers.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        setShowRoleSwitcher(false);
                        if (u.id === currentUser.id) return;
                        setPinModalTargetUser(u);
                        setIsTerminalLocked(true);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                        u.id === currentUser.id
                          ? 'bg-blue-600 text-white font-bold'
                          : 'hover:bg-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="truncate">{u.name}</span>
                      <span className="text-[9px] opacity-80 uppercase">{u.role}</span>
                    </button>
                  ))}
                  <div className="pt-1.5 border-t border-slate-800 space-y-1">
                    {canManageStaff(currentUser) && (
                      <button
                        onClick={() => {
                          setShowRoleSwitcher(false);
                          setShowStaffModal(true);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-sky-300 hover:bg-sky-950/40 transition font-semibold"
                      >
                        <Users className="w-3.5 h-3.5 text-sky-400" />
                        <span>Manage Workers &amp; PINs</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setShowRoleSwitcher(false);
                        setPinModalTargetUser(null);
                        setIsTerminalLocked(true);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-amber-300 hover:bg-amber-950/40 transition font-semibold"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Lock Terminal (PIN)</span>
                    </button>

                    {hasRole(currentUser, 'Admin') && (
                      <button
                        onClick={() => {
                          handleResetData();
                          setShowRoleSwitcher(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-rose-400 hover:bg-rose-950/40 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Sample Data</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </nav>
        );
      })()}

      {/* Main Container */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden print-unlock-overflow">
        {isClientDemoMode && (
          <LiveClientDemoOverlay
            activeTab={activeTab}
            deviceFormat={deviceFormat}
            storeName={displayedStoreName}
            productsCount={products.length}
            transactionsCount={transactions.length}
            branchCount={Math.max(1, groupBranches.length)}
            isSignedInAccount={isAuthorizedCloudUser(firebaseUser)}
            onSelectTab={(tab) => setActiveTab(tab)}
            onToggleDeviceFormat={() => setDeviceFormat('phone')}
            onOpenBarcodePrinter={() => setShowPrintBarcodesModal(true)}
            onOpenMultiBranch={() => setShowMultiBranchModal(true)}
            onOpenBusinessCard={() => setShowBusinessCardModal(true)}
            onResetDemo={handleResetClientDemo}
            onExitDemo={handleExitClientDemo}
          />
        )}

        {/* Non-Intrusive App Update Banner */}
        {(autoUpdating || isAppRefreshing || (updateAvailable && !updateBannerDismissed)) && (
          <div className="print:hidden shrink-0 z-30">
            <AppUpdateBanner
              latestVersion={latestVersion}
              isRefreshing={isAppRefreshing}
              autoUpdating={autoUpdating}
              pendingQueueCount={pendingQueueCount}
              isBusy={isAppUpdateBusy}
              onRefreshNow={() => void triggerSafeRefresh()}
              onDismiss={dismissUpdate}
            />
          </div>
        )}

        {/* Real-Time Offline and Pending Cloud Sync Notification Banner */}
        {!isClientDemoMode && (
          <div className="print:hidden">
            <OfflineSyncBanner
              onTriggerSync={syncPendingQueueToCloud}
              onOpenCloudSync={isShopOwner ? () => setShowCloudSyncModal(true) : undefined}
              conflictCount={syncConflicts.length}
              onOpenConflictAssistant={() => setIsConflictModalOpen(true)}
              isShopOwner={isShopOwner}
              allUsers={allUsers}
              masterPin={masterPin}
            />
          </div>
        )}

        {/* Firestore Quota Notice Banner */}
        {isCloudQuotaExceeded && showQuotaBanner && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-sm z-30 shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex items-center gap-1 bg-slate-950 text-amber-300 px-2 py-0.5 rounded text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5" /> {isSuperAdmin ? 'Quota Notice' : 'Offline Safe Mode'}
              </span>
              <span>
                {isSuperAdmin ? (
                  <>
                    Firebase daily free read units limit flagged (auto re-tests after 20m or midnight Pacific). <strong>POS is running safely in Offline Local Storage Mode</strong>.
                  </>
                ) : (
                  <>
                    <strong>POS is running safely in Offline Local Storage Mode</strong>. All sales and stock updates remain saved on this device.
                  </>
                )}
              </span>
              {isSuperAdmin && (
                <a
                  href={FIREBASE_UPGRADE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-extrabold text-slate-950 hover:text-black ml-1 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Upgrade in Firebase Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {isShopOwner && (
                <>
                  <span className="text-slate-950/60 font-normal">|</span>
                  <button
                    onClick={() => setShowCloudSyncModal(true)}
                    className="underline font-bold text-slate-950 hover:text-black cursor-pointer"
                  >
                    View Details
                  </button>
                </>
              )}
            </div>
            <button
              onClick={() => setShowQuotaBanner(false)}
              className="text-slate-900 hover:text-black p-1 font-bold text-xs cursor-pointer ml-4"
              title="Dismiss banner"
            >
              ✕
            </button>
          </div>
        )}

        {/* Emergency Catalog Recovery Alert Banner: Appears automatically if current catalog has < 50 items and a larger local backup exists (e.g. on Vercel) */}
        {largestRecoverableBackup && (() => {
          const largest = largestRecoverableBackup;

          return (
            <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-slate-950 px-4 py-3 text-xs font-bold flex items-center justify-between shadow-md z-30 shrink-0 border-b border-amber-600">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 bg-black/20 text-slate-950 px-2.5 py-0.5 rounded font-black text-[11px] uppercase tracking-wide">
                  <AlertTriangle className="w-4 h-4 text-slate-950" /> Emergency Recovery Detected
                </span>
                <span>
                  Your catalog currently has {products.length} items, but an emergency snapshot with{' '}
                  <span className="underline font-black">{largest.productsCount} items</span> ({largest.formattedDate}) was found in browser storage!
                </span>
                <button
                  type="button"
                  id="btn-restore-full-catalog-banner"
                  onClick={() => handleRestoreEmergencyBackup(largest.key)}
                  className="bg-slate-950 hover:bg-slate-900 text-amber-300 px-3.5 py-1.5 rounded-xl font-black text-xs transition shadow-sm ml-2 cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restore My {largest.productsCount} Items Now
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDismissedRecoveryBanner(true)}
                className="text-slate-900 hover:text-black p-1 font-bold text-xs cursor-pointer ml-3"
                title="Dismiss"
              >
                ✕
              </button>
            </div>
          );
        })()}

        {/* Referred Merchant 22-Day Welcome Banner */}
        {storeProfile?.referredBy &&
          storeProfile.planType === 'trial' &&
          welcomeBannerDismissedForStore !== storeProfile.id &&
          (() => {
            if (
              safeGetJSON<string>(`rofani_welcome_ref_dismissed_${storeProfile.id}`, '') === '1'
            ) {
              return null;
            }
            return (
              <div className="bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-sky-500/20 border-b border-amber-400/40 bg-slate-900 text-slate-100 px-4 py-2.5 text-xs flex items-center justify-between gap-3 shrink-0 z-30">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-extrabold text-[10px] uppercase">
                    <Gift className="w-3 h-3" /> Referral Bonus Active
                  </span>
                  <span>
                    Welcome to Rofani POS! You were referred by{' '}
                    <strong className="text-amber-300">
                      {storeProfile.referredByStoreName || 'a fellow merchant'}
                    </strong>{' '}
                    — enjoy <strong className="text-emerald-300">22 Days Free Trial</strong> (+15 extra days)!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    safeSetJSON(`rofani_welcome_ref_dismissed_${storeProfile.id}`, '1');
                    setWelcomeBannerDismissedForStore(storeProfile.id);
                  }}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                  aria-label="Dismiss welcome bonus banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })()}

        {/* Daily Email Backup Notification Banner */}
        {backupBanner && (
          <div className={`px-4 py-2.5 text-xs font-semibold flex items-center justify-between shadow-sm z-30 shrink-0 ${
            backupBanner.type === 'success'
              ? 'bg-emerald-600 text-white'
              : backupBanner.type === 'info'
              ? 'bg-sky-600 text-white'
              : 'bg-red-600 text-white'
          }`}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex items-center gap-1 bg-black/20 text-white px-2 py-0.5 rounded text-[11px] font-bold">
                <Mail className="w-3.5 h-3.5" /> Email Backup
              </span>
              <span>{backupBanner.message}</span>
              <button
                onClick={() => setShowDailyEmailBackupModal(true)}
                className="underline font-bold text-white hover:text-sky-100 cursor-pointer ml-2"
              >
                {backupBanner.type === 'info' ? 'Set Backup Email' : 'View Backup Details'}
              </button>
            </div>
            <button
              onClick={handleDismissBackupBanner}
              className="p-1 hover:bg-black/20 rounded text-white cursor-pointer ml-2"
              title="Dismiss for today"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Responsive Mobile Top Header for Smartphones & Tablets (hidden on Menu tab which has its own compact header) */}
        {activeTab !== 'menu' && (
        <div dir="ltr" className="print:hidden lg:hidden bg-slate-900 border-b border-slate-800 shrink-0 z-20 text-white">
          {/* Primary Row: Menu, Back, truncated Rofani POS title, Sell, and Sync */}
          <div className="px-3 py-2 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition cursor-pointer shrink-0 relative z-10 border border-slate-700/70 flex items-center justify-center"
                title="Open Navigation Menu"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              {activeTab !== 'pos' && (
                <button
                  type="button"
                  onClick={navigateBack}
                  className="h-8 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition active:scale-95"
                  aria-label="Back to previous screen"
                  title="Go Back"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{t('nav.back')}</span>
                </button>
              )}
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center font-black text-white text-xs shrink-0 shadow-md">
                  R
                </div>
                <div className="min-w-0 flex-1 relative">
                  <span className="font-black text-xs tracking-wide block leading-tight truncate">Rofani POS</span>
                  {canManageBranches && groupBranches.length > 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowMobileHeaderBranchMenu((prev) => !prev)}
                        className="mt-0.5 inline-flex items-center gap-1 max-w-full px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[9px] font-bold text-sky-300 cursor-pointer"
                      >
                        <GitBranch className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{displayedStoreName}</span>
                        <ChevronDown className="w-2.5 h-2.5 shrink-0" />
                      </button>
                      {showMobileHeaderBranchMenu && (
                        <div className="absolute left-0 top-full mt-1.5 w-60 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50 space-y-1">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Switch Branch ({groupBranches.length})
                          </div>
                          <div className="max-h-48 overflow-y-auto space-y-1">
                            {groupBranches.map((br) => {
                              const isCurrent = br.id === (effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : ''));
                              const eff = getEffectiveBranchStatus(br, isOwnerAccount);
                              return (
                                <button
                                  key={br.id}
                                  type="button"
                                  onClick={() => {
                                    setShowMobileHeaderBranchMenu(false);
                                    handleSwitchBranchStore(br.id);
                                  }}
                                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer ${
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
                          {canManageBranches && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowMobileHeaderBranchMenu(false);
                                setShowMultiBranchModal(true);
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
                    <span className="text-[9px] text-slate-400 font-mono block truncate">
                      {(() => {
                        const activeName = stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || '';
                        return activeName && !isLegacyRofaniStoreBrand(activeName)
                          ? activeName
                          : 'Retail & Wholesale POS';
                      })()}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Primary Actions: Sell + Sync on <768px; extended inline controls on tablets >=768px */}
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              <button
                type="button"
                id="btn-responsive-mobile-sell"
                onClick={handleMobileMakeSaleBarClick}
                className="h-8 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold text-xs px-2.5 rounded-full flex items-center gap-1 shrink-0 shadow-sm transition cursor-pointer whitespace-nowrap"
                title="Open POS Register / New Sale"
                aria-label="Sell — Open POS Register"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{t('header.sell')}</span>
              </button>

              <button
                type="button"
                id="btn-responsive-mobile-sync-now"
                onClick={() => void handleManualCloudRefresh({ forceOverrideCooldown: manualSyncCooldownSec > 0 })}
                disabled={isManualRefreshing}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed ${
                  pendingSyncBadgeCount > 0
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-sky-300'
                }`}
                title={
                  `${
                    pendingSyncBadgeCount > 0
                      ? `Retry ${pendingSyncBadgeCount} pending sale(s) and pull updated items`
                      : 'Sync Now — upload pending sales and pull latest delta updates'
                  }\nStore: ${effectiveCloudStoreId || getActiveTenantStoreId() || 'local'} | Worker: ${
                    currentUser?.id || 'guest'
                  }/${currentUser?.role || 'Staff'} | Last Sync: ${lastSyncedTime || 'Not yet'} | Queue: ${pendingSyncBadgeCount}`
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isManualRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
                <span>
                  {isManualRefreshing
                    ? 'Syncing...'
                    : manualSyncCooldownSec > 0
                    ? `Wait ${manualSyncCooldownSec}s`
                    : pendingSyncBadgeCount > 0
                    ? `Sync Queue (${pendingSyncBadgeCount})`
                    : 'Sync Now'}
                </span>
              </button>

              {/* Inline secondary actions ONLY on wider tablets (768px-1023px) */}
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <NetworkStatusBadge
                  onClick={
                    isShopOwner
                      ? () => setShowCloudSyncModal(true)
                      : () => void handleManualCloudRefresh()
                  }
                />

                <button
                  type="button"
                  onClick={() => {
                    if (isShopOwner) {
                      setShowCloudSyncModal(true);
                    } else {
                      void handleManualCloudRefresh();
                    }
                  }}
                  title={
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'Firestore Daily Quota Reached — Serving from Local Cache Mode'
                      : cloudSyncStatus === 'offline'
                      ? 'Serving from Local Cache Mode (Offline)'
                      : isShopOwner
                      ? 'Live Cloud Sync & Multi-Phone Share'
                      : 'Cloud Sync Status — tap to Sync Now'
                  }
                  className={`px-2.5 py-1.5 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold shadow-sm cursor-pointer shrink-0 whitespace-nowrap ${
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'bg-amber-950/90 text-amber-200 border-amber-700'
                      : cloudSyncStatus === 'offline'
                      ? 'bg-slate-800 text-slate-200 border-slate-700'
                      : cloudSyncStatus === 'error'
                      ? 'bg-rose-950/90 text-rose-200 border-rose-700'
                      : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                  }`}
                >
                  <Cloud className={`w-3.5 h-3.5 shrink-0 ${
                    cloudSyncStatus === 'quota_exceeded'
                      ? 'text-amber-400'
                      : cloudSyncStatus === 'offline'
                      ? 'text-slate-400'
                      : cloudSyncStatus === 'error'
                      ? 'text-rose-400'
                      : 'text-sky-400'
                  }`} />
                  <span>
                    {cloudSyncStatus === 'quota_exceeded'
                      ? 'Local Cache'
                      : cloudSyncStatus === 'offline'
                      ? 'Local Mode'
                      : cloudSyncStatus === 'error'
                      ? 'Sync Retry'
                      : cloudSyncStatus === 'syncing'
                      ? 'Syncing...'
                      : 'Live Sync'}
                  </span>
                </button>

                <PWAInstallButton compact onOpenInstallModal={() => setShowInstallModal(true)} />

                <button
                  type="button"
                  onClick={() => setShowStockAlertModal(true)}
                  className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-300 hover:text-white transition relative flex items-center justify-center shrink-0 overflow-visible cursor-pointer"
                  title={
                    lowStockCount > 0
                      ? `${lowStockCount} active stock ${lowStockCount === 1 ? 'alert' : 'alerts'}`
                      : 'Stock Alert Notifications'
                  }
                  aria-label="Stock Alert Notifications"
                >
                  <Bell className={`w-3.5 h-3.5 ${lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}`} />
                  {lowStockCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-slate-900">
                      {lowStockCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleToggleSoundEffects}
                  data-no-feedback="true"
                  className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                    soundEffectsEnabled
                      ? 'bg-emerald-900/70 border-emerald-500/60 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                  title={soundEffectsEnabled ? 'Button Sound Effects: ON (Tap to mute)' : 'Button Sound Effects: MUTED (Tap to turn on)'}
                >
                  {soundEffectsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTerminalLocked(true)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl cursor-pointer shrink-0"
                  title="Lock Terminal PIN"
                >
                  <Lock className="w-3.5 h-3.5" />
                </button>

                {isShopOwner && hasTabPermission(currentUser, 'settings') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-300 hover:text-white rounded-xl cursor-pointer shrink-0"
                    title="Settings"
                    aria-label="Settings"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Secondary Scrollable Strip on Phones (<768px): Download, Cloud Status, Alerts, Sound, Lock & Owner Settings */}
          <div className="md:hidden px-3 py-1.5 bg-slate-950/85 border-t border-slate-800/80 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1.5 shrink-0">
              <NetworkStatusBadge
                onClick={
                  isShopOwner
                    ? () => setShowCloudSyncModal(true)
                    : () => void handleManualCloudRefresh()
                }
              />
              <button
                type="button"
                onClick={() => {
                  if (isShopOwner) {
                    setShowCloudSyncModal(true);
                  } else {
                    void handleManualCloudRefresh();
                  }
                }}
                title={
                  cloudSyncStatus === 'quota_exceeded'
                    ? 'Firestore Daily Quota Reached — Serving from Local Cache Mode'
                    : cloudSyncStatus === 'offline'
                    ? 'Serving from Local Cache Mode (Offline)'
                    : isShopOwner
                    ? 'Live Cloud Sync & Multi-Phone Share'
                    : 'Cloud Sync Status — tap to Sync Now'
                }
                className={`h-7 px-2 rounded-lg border transition flex items-center gap-1 text-[10px] font-bold shadow-sm cursor-pointer shrink-0 whitespace-nowrap ${
                  cloudSyncStatus === 'quota_exceeded'
                    ? 'bg-amber-950/90 text-amber-200 border-amber-700'
                    : cloudSyncStatus === 'offline'
                    ? 'bg-slate-800 text-slate-200 border-slate-700'
                    : cloudSyncStatus === 'error'
                    ? 'bg-rose-950/90 text-rose-200 border-rose-700'
                    : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                }`}
              >
                <Cloud className={`w-3 h-3 shrink-0 ${
                  cloudSyncStatus === 'quota_exceeded'
                    ? 'text-amber-400'
                    : cloudSyncStatus === 'offline'
                    ? 'text-slate-400'
                    : cloudSyncStatus === 'error'
                    ? 'text-rose-400'
                    : 'text-sky-400'
                }`} />
                <span>
                  {cloudSyncStatus === 'quota_exceeded'
                    ? 'Local Cache'
                    : cloudSyncStatus === 'offline'
                    ? 'Local Mode'
                    : cloudSyncStatus === 'error'
                    ? 'Sync Retry'
                    : cloudSyncStatus === 'syncing'
                    ? 'Syncing...'
                    : 'Live Sync'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <PWAInstallButton compact onOpenInstallModal={() => setShowInstallModal(true)} />

              <button
                type="button"
                onClick={() => setShowStockAlertModal(true)}
                className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-200 hover:text-white transition inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer text-[10px] font-bold"
                title={
                  lowStockCount > 0
                    ? `${lowStockCount} active stock ${lowStockCount === 1 ? 'alert' : 'alerts'}`
                    : 'Stock Alert Notifications'
                }
                aria-label="Stock Alert Notifications"
              >
                <Bell className={`w-3 h-3 shrink-0 ${lowStockCount > 0 ? 'text-amber-400' : 'text-slate-300'}`} />
                <span>Alerts</span>
                {lowStockCount > 0 && (
                  <span className="min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold font-mono tabular-nums inline-flex items-center justify-center">
                    {lowStockCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleSoundEffects}
                data-no-feedback="true"
                className={`h-7 w-7 rounded-lg border transition flex items-center justify-center shrink-0 cursor-pointer ${
                  soundEffectsEnabled
                    ? 'bg-emerald-900/70 border-emerald-500/60 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
                title={soundEffectsEnabled ? 'Button Sound Effects: ON (Tap to mute)' : 'Button Sound Effects: MUTED (Tap to turn on)'}
                aria-label="Toggle Sound Effects"
              >
                {soundEffectsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setIsTerminalLocked(true)}
                className="h-7 w-7 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 hover:text-amber-200 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                title="Lock Terminal / Switch Staff PIN / Log Out"
                aria-label="Lock Terminal / Switch Staff PIN"
              >
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              </button>

              {isShopOwner && hasTabPermission(currentUser, 'settings') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="h-7 w-7 bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-slate-300 hover:text-white rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                  title="Settings"
                  aria-label="Settings"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Top Header Stats Bar for Desktop & Laptop Viewports */}
        <header className="print:hidden hidden lg:flex min-h-16 h-auto py-2.5 lg:h-20 bg-white border-b border-slate-200 items-center justify-between px-4 xl:px-8 shrink-0 shadow-sm z-10 gap-3">
          <div className="flex items-center gap-4 xl:gap-8 min-w-0">
            {activeTab !== 'pos' && (
              <button
                type="button"
                onClick={navigateBack}
                className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition active:scale-95"
                aria-label="Back to previous screen"
                title="Go Back"
              >
                <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{t('nav.back')}</span>
              </button>
            )}
            <div className="flex flex-col shrink-0">
              <span className="text-[10px] xl:text-[11px] text-slate-500 uppercase tracking-widest font-bold">
                {t('header.todaysSales')}
              </span>
              {isShopOwner ? (
                <button
                  type="button"
                  onClick={() => {
                    setReportsNavIntent({ nonce: Date.now(), reportId: 'sale_report', datePreset: 'today' });
                    setActiveTab('reports');
                  }}
                  className="text-lg xl:text-xl font-extrabold text-slate-900 font-mono hover:text-sky-600 hover:underline transition text-left cursor-pointer"
                  title="Open Today's Sales report"
                >
                  {formatMoney(todaySales > 0 ? todaySales : totalGrossSales, { currency: activeCurrency, showDecimals: true })}
                </button>
              ) : (
                <span className="text-sm xl:text-base font-extrabold text-slate-400 font-mono">
                  Owner Only
                </span>
              )}
            </div>

            {isShopOwner && canViewGrossProfit(currentUser) && (
              <div className="hidden xl:flex flex-col border-l border-slate-200 pl-4 xl:pl-8 shrink-0">
                <span className="text-[11px] text-slate-500 uppercase tracking-widest font-bold">
                  {t('header.grossProfitMargin')}
                </span>
                <span className="text-xl font-extrabold text-emerald-600 font-mono">
                  +{profitMarginPercent.toFixed(1)}% ({formatMoney(grossProfitAmount, { currency: activeCurrency, showDecimals: true })})
                </span>
              </div>
            )}

            <div className="flex flex-col border-l border-slate-200 pl-4 xl:pl-8 shrink-0">
              <span className="text-[10px] xl:text-[11px] text-slate-500 uppercase tracking-widest font-bold">
                {t('header.lowStockAlert')}
              </span>
              <button
                onClick={() => {
                  setActiveTab('inventory');
                  setInventoryLowStockOnly(true);
                }}
                className={`text-lg xl:text-xl font-extrabold font-mono hover:underline flex items-center gap-1.5 transition text-left cursor-pointer ${
                  lowStockCount > 0 ? 'text-rose-500 font-black' : 'text-slate-700'
                }`}
                title="Click to view only low stock / alerted items in inventory"
              >
                <AlertTriangle className={`w-4 h-4 ${lowStockCount > 0 ? 'text-rose-500 animate-pulse' : 'text-slate-400'}`} />
                <span>{lowStockCount.toString().padStart(2, '0')} Items</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {/* Real-Time Network & Offline Status Indicator */}
            <NetworkStatusBadge
              onClick={
                isShopOwner
                  ? () => setShowCloudSyncModal(true)
                  : () => void handleManualCloudRefresh()
              }
            />

            {/* Stock Alert & Daily Digest Bell Button */}
            <button
              onClick={() => setShowStockAlertModal(true)}
              title="Stock Alert & Daily Email Digest Center"
              className={`relative px-3 py-2 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer ${
                lowStockCount > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Bell className={`w-4 h-4 ${lowStockCount > 0 ? 'text-amber-600' : 'text-slate-500'}`} />
              <span>{t('header.stockAlerts')}</span>
              {lowStockCount > 0 && (
                <span className="bg-red-600 text-white text-[10px] font-extrabold font-mono tabular-nums px-1.5 py-0.2 rounded-full shadow-sm">
                  {lowStockCount}
                </span>
              )}
            </button>

            {/* Direct "+ New Sale" Button in Top Header */}
            <button
              id="btn-top-new-sale"
              onClick={handleGlobalNewSale}
              title="Quick Start New POS Sale"
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl transition flex items-center gap-1.5 text-xs font-extrabold shadow-md shadow-emerald-600/25 border border-emerald-400/30 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t('header.newSale')}</span>
            </button>

            {/* Cloud Sync & Share Across Mobile Phones Button in Top Header (visible for both owners & workers) */}
            <button
              id="btn-desktop-cloud-status"
              onClick={() => {
                if (isShopOwner) {
                  setShowCloudSyncModal(true);
                } else {
                  void handleManualCloudRefresh();
                }
              }}
              title={
                cloudSyncStatus === 'quota_exceeded'
                  ? 'Firestore Daily Quota Reached: Operating smoothly in Local Cache Mode'
                  : cloudSyncStatus === 'offline'
                  ? 'Offline Local Cache Mode: Changes stay saved locally until cloud sync resumes'
                  : cloudSyncStatus === 'error'
                  ? 'Last cloud sync had an error — click to retry'
                  : lastSyncedTime
                  ? `Live Cloud Sync Active (Last synced: ${lastSyncedTime})`
                  : isShopOwner
                  ? 'Live Cloud Synchronization & Share with Worker Mobile Phones'
                  : 'Cloud Sync Status — click to pull latest catalog & sync queued sales'
              }
              className={`px-3 py-2 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer ${
                cloudSyncStatus === 'quota_exceeded'
                  ? 'bg-amber-950/70 hover:bg-amber-900/70 text-amber-200 border-amber-500/50'
                  : cloudSyncStatus === 'offline'
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                  : cloudSyncStatus === 'error'
                  ? 'bg-rose-950/70 hover:bg-rose-900/70 text-rose-200 border-rose-500/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-slate-700'
              }`}
            >
              <Cloud className={`w-4 h-4 ${
                cloudSyncStatus === 'quota_exceeded'
                  ? 'text-amber-400'
                  : cloudSyncStatus === 'offline'
                  ? 'text-slate-400'
                  : cloudSyncStatus === 'error'
                  ? 'text-rose-400'
                  : 'text-sky-400'
              }`} />
              <span className="inline">
                {cloudSyncStatus === 'quota_exceeded'
                  ? 'Local Cache'
                  : cloudSyncStatus === 'offline'
                  ? 'Local Mode'
                  : cloudSyncStatus === 'error'
                  ? 'Sync Issue'
                  : cloudSyncStatus === 'syncing'
                  ? 'Syncing...'
                  : 'Live Sync'}
              </span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  cloudSyncStatus === 'quota_exceeded'
                    ? 'bg-amber-500'
                    : cloudSyncStatus === 'offline'
                    ? 'bg-slate-400'
                    : cloudSyncStatus === 'error'
                    ? 'bg-rose-500'
                    : cloudSyncStatus === 'syncing'
                    ? 'bg-sky-500 animate-pulse'
                    : 'bg-emerald-500'
                }`}
                title={
                  cloudSyncStatus === 'quota_exceeded'
                    ? 'Local Cache Mode (Cloud Quota Reached)'
                    : cloudSyncStatus === 'offline'
                    ? 'Local Cache Mode (Offline)'
                    : cloudSyncStatus === 'error'
                    ? 'Sync error — click to retry'
                    : 'Live Cloud Sync active'
                }
              />
            </button>

            {/* Daily Automatic Email Backup (Gmail) Button */}
            {isShopOwner && (
              <button
                type="button"
                id="btn-header-email-backup"
                data-feedback="backup"
                onClick={() => setShowDailyEmailBackupModal(true)}
                title="Daily Automatic Email Backup (Gmail) & Full JSON Backup"
                className="px-3 py-2 bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-500 hover:to-sky-500 text-white rounded-xl border border-emerald-400/70 ring-2 ring-emerald-400/30 transition flex items-center gap-1.5 text-xs font-extrabold shadow-md shadow-emerald-600/25 shrink-0 cursor-pointer active:scale-95"
              >
                <Mail className="w-4 h-4 text-amber-200" />
                <span className="hidden xl:inline">Full Backup</span>
              </button>
            )}

            {/* Button Sound Feedback On/Off Toggle */}
            <button
              type="button"
              data-no-feedback="true"
              onClick={handleToggleSoundEffects}
              title={soundEffectsEnabled ? 'Button Sound & Highlight: ON (Click to mute sound)' : 'Button Sound: MUTED (Click to enable sound)'}
              className={`p-2 lg:px-2.5 lg:py-2 rounded-xl border transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer ${
                soundEffectsEnabled
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200'
              }`}
            >
              {soundEffectsEnabled ? <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <VolumeX className="w-4 h-4 text-slate-500 shrink-0" />}
              <span className="hidden 2xl:inline">{soundEffectsEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            {/* AI Worker Assistant Button */}
            <button
              onClick={() => setShowAiAssistantModal(true)}
              title="Open AI Assistant for New Workers & Onboarding Guidance"
              className="px-3 py-2 bg-gradient-to-r from-indigo-600 via-purple-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white rounded-xl transition flex items-center gap-1.5 text-xs font-bold shadow-md shadow-indigo-600/20 border border-white/20 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
              <span className="hidden xl:inline">AI Co-Pilot</span>
            </button>

            {/* Multi-Store Branch Selector / 1-Tap Switcher Button */}
            {canManageBranches && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (groupBranches.length > 1) {
                      setShowDesktopBranchMenu((prev) => !prev);
                    } else {
                      setShowStoreManagerModal(true);
                    }
                  }}
                  title="Manage & Switch Multi-Store Branches / Outlets"
                  className="p-2 lg:px-2.5 lg:py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl border border-indigo-200 transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer"
                >
                  {groupBranches.length > 1 ? (
                    <GitBranch className="w-4 h-4 text-indigo-600 shrink-0" />
                  ) : (
                    <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                  )}
                  <span className="hidden xl:inline max-w-[120px] truncate">
                    {displayedStoreName}
                  </span>
                  {groupBranches.length > 1 && <ChevronDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                </button>

                {showDesktopBranchMenu && groupBranches.length > 1 && (
                  <div className="absolute right-0 top-full mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2 z-50 text-slate-100 space-y-1.5">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>Switch Active Branch</span>
                      <span>{groupBranches.length} Shops</span>
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-1">
                      {groupBranches.map((br) => {
                        const isCurrent = br.id === (effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : ''));
                        const eff = getEffectiveBranchStatus(br, isOwnerAccount);
                        return (
                          <button
                            key={br.id}
                            type="button"
                            onClick={() => {
                              setShowDesktopBranchMenu(false);
                              handleSwitchBranchStore(br.id);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                              isCurrent
                                ? 'bg-sky-600/25 border border-sky-500/40 text-white font-bold'
                                : 'hover:bg-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{br.branchName || br.storeName}</div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                                <span>{br.branchCity || 'Branch'}</span>
                                <span>•</span>
                                <span
                                  className={`capitalize font-semibold ${
                                    eff === 'active'
                                      ? 'text-emerald-400'
                                      : eff === 'trial'
                                      ? 'text-sky-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {eff}
                                </span>
                              </div>
                            </div>
                            {isCurrent && <Check className="w-4 h-4 text-sky-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="pt-1.5 border-t border-slate-800 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowDesktopBranchMenu(false);
                          setShowMultiBranchModal(true);
                        }}
                        className="px-2.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        <span>Branch Hub</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDesktopBranchMenu(false);
                          setShowStoreManagerModal(true);
                        }}
                        className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        <span>Stock Transfers</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Manage Workers (Add, Edit, Delete, PINs) */}
            {canManageStaff(currentUser) && (
              <button
                onClick={() => setShowStaffModal(true)}
                title="Manage Workers (Add, Edit, Delete) & Terminal PINs"
                className="p-2 lg:px-2.5 lg:py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl border border-purple-200 transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer"
              >
                <Users className="w-4 h-4 text-purple-600 shrink-0" />
                <span className="hidden xl:inline">Workers</span>
              </button>
            )}

            {/* Lock Terminal PIN Screen Button */}
            <button
              onClick={() => setIsTerminalLocked(true)}
              title="Lock Register / PIN Auth Screen"
              className="p-2 lg:px-2.5 lg:py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl border border-amber-200 transition flex items-center gap-1.5 text-xs font-bold shadow-sm shrink-0 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="hidden xl:inline">Lock PIN</span>
            </button>

            {/* Sidebar collapse button */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              title={isSidebarCollapsed ? "Expand Sidebar Menu" : "Collapse Sidebar for Full View"}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              {isSidebarCollapsed ? <PanelLeft className="w-4 h-4 text-blue-600" /> : <PanelLeftClose className="w-4 h-4 text-slate-600" />}
              <span className="hidden xl:inline">{isSidebarCollapsed ? "Show Menu" : "Full Canvas"}</span>
            </button>

            {/* Native Browser Fullscreen Button */}
            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen Mode"}
              className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4 text-blue-600" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Launch App in Dedicated Full Browser Tab */}
            <button
              onClick={openInNewTab}
              title="Open Application in Full New Tab (No Studio Frame)"
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-md shadow-blue-600/20"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Full View</span>
            </button>

            {/* Manual Sync Now / Sync Queue (N) Button */}
            <button
              type="button"
              id="btn-desktop-manual-sync-now"
              onClick={() => void handleManualCloudRefresh({ forceOverrideCooldown: manualSyncCooldownSec > 0 })}
              disabled={isManualRefreshing}
              title={
                `${
                  pendingSyncBadgeCount > 0
                    ? `Retry ${pendingSyncBadgeCount} pending offline sale(s) and pull updated items`
                    : 'Upload pending offline sales and pull incremental delta updates from Cloud'
                }\nStore: ${effectiveCloudStoreId || getActiveTenantStoreId() || 'local'} | Worker: ${
                  currentUser?.id || 'guest'
                }/${currentUser?.role || 'Staff'} | Last Sync: ${lastSyncedTime || 'Not yet'} | Queue: ${pendingSyncBadgeCount}`
              }
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition border shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                pendingSyncBadgeCount > 0
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border-slate-700'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isManualRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
              <span>
                {isManualRefreshing
                  ? 'Syncing...'
                  : manualSyncCooldownSec > 0
                  ? `Wait ${manualSyncCooldownSec}s`
                  : pendingSyncBadgeCount > 0
                  ? `Sync Queue (${pendingSyncBadgeCount})`
                  : 'Sync Now'}
              </span>
            </button>

            {/* Install App on Mobile Phone Button (hides when already installed in standalone mode) */}
            <PWAInstallButton onOpenInstallModal={() => setShowInstallModal(true)} />

            {/* Format Selector: Clear Desktop vs Mobile Phone Switch */}
            <div
              className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-700 shadow-sm shrink-0"
              role="group"
              aria-label="Switch between Desktop and Mobile Phone view"
            >
              <button
                type="button"
                id="btn-desktop-header-switch-computer"
                onClick={() => setDeviceFormat('computer')}
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 bg-blue-600 text-white shadow-sm cursor-pointer"
                title="Desktop Computer Format (Active)"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button
                type="button"
                id="btn-desktop-header-switch-phone"
                onClick={() => setDeviceFormat('phone')}
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                title="Switch to Mobile Phone Version"
              >
                <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                <span>Mobile View</span>
              </button>
            </div>

            <div className="relative hidden sm:block">
              <input
                type="text"
                placeholder="Scan QR code or search items..."
                onClick={() => setActiveTab('pos')}
                className="w-56 bg-slate-100 border-none rounded-xl px-10 py-2 text-xs focus:ring-2 focus:ring-blue-500 focus:bg-white text-slate-800 transition"
              />
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            </div>

            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={() => setShowStockAlertModal(true)}
                className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 text-rose-600 relative transition cursor-pointer"
                title={`${lowStockCount} active stock ${lowStockCount === 1 ? 'alert' : 'alerts'}`}
                aria-label={`${lowStockCount} active stock alerts`}
              >
                <Bell className="w-4 h-4" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-extrabold font-mono tabular-nums rounded-full flex items-center justify-center ring-2 ring-white">
                  {lowStockCount}
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Dynamic Workspace Canvas for Computer Format */}
        <div
          dir={appDir}
          className={`flex-1 min-h-0 overflow-y-auto print-unlock-overflow ${
            activeTab === 'pos' && isMobileSearchActive ? 'pb-4 lg:pb-0' : 'pb-28 lg:pb-0'
          } ${
            activeTab === 'menu'
              ? 'bg-[#0f172a] text-slate-100'
              : 'bg-slate-900 text-slate-100 lg:bg-slate-50 lg:text-slate-900'
          }`}
        >
          <ErrorBoundary
            resetKey={`${activeTab}:${workspaceRecoveryNonce}`}
            fallbackTitle="Workspace View Recovered"
            onError={() => {
              workspaceErrorActiveRef.current = true;
            }}
            onRecover={() => resetTransientSubViewsAndModals()}
            onGoHome={() => resetTransientSubViewsAndModals({ goHome: true })}
          >
            {renderActiveTabContent()}
          </ErrorBoundary>
        </div>

        {/* Floating 9-Dot Shortcuts & Calculator Suite Trigger */}
        <div className="print:hidden">
          <MobileQuickToolsBar
            placement="responsiveMobile"
            hidden={shouldHideMobileQuickTools}
            activeTab={activeTab}
            onMakeSale={handleMobileMakeSaleBarClick}
            onNavigateTab={(tab) => {
              if (tab === 'contacts') {
                setContactsNavIntent({
                  nonce: Date.now(),
                  tab: 'customers',
                  subView: 'directory',
                  customerFilter: 'all',
                  resetModals: true,
                });
              }
              setActiveTab(tab);
            }}
            onOpenAiAssistant={() => setShowAiAssistantModal(true)}
            onOpenStoreManager={canManageBranches ? () => setShowStoreManagerModal(true) : undefined}
            activeStoreName={displayedStoreName}
            stores={canManageBranches ? stores : []}
            activeStoreId={activeStoreId}
            onSelectActiveStore={canManageBranches ? (id) => setActiveStoreId(id) : undefined}
            onUseCalcAmountInPos={(_amt) => {
              setActiveTab('pos');
            }}
            onOpenBarcodeScanner={handleMobileOpenBarcodeScanner}
            onScanManualBarcode={handleMobileManualBarcode}
            onOpenAiScanner={handleMobileOpenAiScanner}
            onApplyQuickDiscount={handleMobileApplyQuickDiscount}
            onClearQuickDiscount={handleMobileClearQuickDiscount}
            cartSummary={mobileCartSummary}
            canGiveDiscounts={hasWorkerPermission(currentUser, 'canGiveDiscounts')}
            currentUser={currentUser}
          />
        </div>

        {/* Fixed 5-Tab Dark Bottom Navigation Bar (Mobile Screens — hidden when POS search keyboard is active) */}
        {!(activeTab === 'pos' && isMobileSearchActive) && (
        <nav
          dir="ltr"
          aria-label="Mobile Bottom Navigation"
          className={`print:hidden lg:hidden fixed bottom-0 left-0 right-0 z-50 min-h-16 bg-slate-900 border-t border-slate-800 px-1 pt-1 pb-safe grid ${
            isShopOwner ? 'grid-cols-5' : 'grid-cols-4'
          } items-center`}
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('pos');
              setIsMobileMenuOpen(false);
            }}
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
              onClick={() => {
                setActiveTab('reports');
                setIsMobileMenuOpen(false);
              }}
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
            onClick={() => {
              setActiveTab('inventory');
              setIsMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
              activeTab === 'inventory' ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Package className="w-5 h-5 mb-0.5" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.items')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('menu');
              setIsMobileMenuOpen(false);
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition cursor-pointer ${
              activeTab === 'menu' ? 'text-[#38bdf8] font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.menu')}</span>
          </button>

          <button
            type="button"
            id="btn-bottom-nav-switch-mode"
            onClick={() => {
              setDeviceFormat('phone');
              setIsMobileMenuOpen(false);
            }}
            className="min-h-[44px] flex flex-col items-center justify-center py-1 rounded-xl transition text-slate-300 hover:text-[#38bdf8] cursor-pointer"
            title="Switch to Mobile Phone Version"
          >
            <Smartphone className="w-5 h-5 mb-0.5 text-[#38bdf8]" />
            <span className="text-[9px] font-bold tracking-tight whitespace-nowrap truncate max-w-full px-0.5">{t('nav.mobileView')}</span>
          </button>
        </nav>
        )}

        {/* Bottom Status & Quick Action Bar (Desktop Screens) */}
        <footer className="print:hidden hidden lg:flex h-12 bg-white border-t border-slate-200 items-center px-6 justify-between shrink-0 text-xs font-semibold text-slate-600">
          <div className="flex items-center gap-5">
            {isShopOwner && (
              <>
                <button
                  onClick={() => setActiveTab('reports')}
                  className="flex items-center gap-1.5 hover:text-blue-600 transition"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                  <span>SMS Receipt Utility</span>
                </button>
                <button
                  onClick={() => setActiveTab('reports')}
                  className="flex items-center gap-1.5 hover:text-emerald-600 transition"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>WhatsApp Share</span>
                </button>
              </>
            )}
          </div>

          <div className="text-[10px] text-slate-400 font-mono tracking-wider">
            ROFANI POS OS v4.2.0 • TERMINAL: T-09-NY •{' '}
            <span className="text-emerald-600 font-bold uppercase">Online</span>
          </div>
        </footer>
      </main>

      {/* Terminal PIN Lock Screen Modal */}
      <PinLoginModal
        isOpen={isTerminalLocked}
        users={allUsers}
        currentUser={null}
        initialTargetUser={pinModalTargetUser}
        onLoginSuccess={handleLoginSuccess}
        onClose={() => {
          setPinModalTargetUser(null);
          if (!requirePinOnStartup) {
            setIsTerminalLocked(false);
          }
        }}
        isMandatory={requirePinOnStartup}
        masterPin={masterPin}
        biometricUnlockEnabled={biometricUnlockEnabled}
        storeName={displayedStoreName}
        recoveryEmail={ownerRecoveryEmail}
        emergencyKey={emergencyRecoveryKey}
        onResetAdminPin={handleResetAdminPin}
        onResetMasterPin={handleUpdateMasterPin}
        authenticatedOwnerEmail={
          firebaseUser?.emailVerified &&
          (isSuperAdminEmail(firebaseUser.email) || isOwnerAccount)
            ? firebaseUser.email || ''
            : ''
        }
      />

      {/* Staff Worker Credentials & PIN Generator Modal */}
      <StaffManagementModal
        isOpen={showStaffModal}
        onClose={() => setShowStaffModal(false)}
        users={allUsers}
        currentUser={currentUser}
        onAddUser={handleAddUser}
        onUpdateUser={handleUpdateUser}
        onDeleteUser={handleDeleteUser}
      />

      {/* PWA Mobile Installation Instructions Modal */}
      <InstallPwaModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />

      {/* Cloud Sync & Real-Time Worker Phone Sharing Modal */}
      <CloudSyncModal
        isOpen={showCloudSyncModal}
        onClose={() => setShowCloudSyncModal(false)}
        products={products}
        allUsers={allUsers}
        transactions={transactions}
        customers={customers}
        suppliers={suppliers}
        expenses={expenses}
        cloudSyncStatus={cloudSyncStatus}
        lastSyncedTime={lastSyncedTime}
        isQuotaExceeded={isCloudQuotaExceeded}
        onTriggerSync={syncPendingQueueToCloud}
        conflictCount={syncConflicts.length}
        onOpenConflictAssistant={() => setIsConflictModalOpen(true)}
        onSyncCatalogComplete={() => {
          setCloudSyncStatus('synced');
          setLastSyncedTime(new Date().toLocaleTimeString());
        }}
        onSyncError={() =>
          setCloudSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error')
        }
        onPullFromCloud={() => handlePullFromCloud({ fullRebuild: false })}
        onFullResync={() => handlePullFromCloud({ fullRebuild: true })}
        onRepairResync={handleRepairFullResync}
        onSyncDelta={() => handleSyncDeltaFromCloud(true, { allowManual: true })}
        onRetryCloudSyncCheck={handleRetryQuotaCloudCheck}
        onEmergencyRestore={handleRestoreEmergencyBackup}
        masterPin={masterPin}
        requirePinOnStartup={requirePinOnStartup}
        onLockNow={() => setIsTerminalLocked(true)}
        recoveryEmail={ownerRecoveryEmail}
        emergencyKey={emergencyRecoveryKey}
        firebaseUser={firebaseUser}
        activeStoreId={effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
        activeStoreName={displayedStoreName}
        isSuperAdmin={isSuperAdmin}
        isShopOwner={isShopOwner}
        currentUser={currentUser}
      />

      {/* Subscription Plans & M-Pesa Payment Modal */}
      <SubscriptionPlansModal
        isOpen={showPlansModal}
        onClose={() => {
          setShowPlansModal(false);
          setPlansTargetBranch(null);
        }}
        isExpiredLock={false}
        isOwnerAccount={isOwnerAccount}
        storeId={resolvedPlanBranchProfile?.id || effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
        storeProfile={resolvedPlanBranchProfile}
        primaryProfile={storeProfile}
        groupBranches={groupBranches}
        onSwitchBranch={handleSwitchBranchStore}
        onSubscriptionUpdated={handleSubscriptionProfileUpdated}
        onOpenAiAssistant={() => setShowAiAssistantModal(true)}
      />

      {/* Owner-Only Super Admin Subscribers Control Panel */}
      {isSuperAdmin && (
        <SuperAdminSubscribersModal
          isOpen={showSuperAdminModal}
          onClose={() => setShowSuperAdminModal(false)}
        />
      )}

      {/* Client Special Feature Request Modal */}
      <SuggestFeatureModal
        isOpen={showSuggestFeatureModal}
        onClose={() => setShowSuggestFeatureModal(false)}
        storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        defaultPhone={storeProfile?.phone || currentUser?.phone || ''}
        defaultContactName={currentUser?.name || ''}
        isCloudSignedIn={isAuthorizedCloudUser(firebaseUser)}
        activeStoreId={effectiveCloudStoreId || primaryCloudStoreId || undefined}
      />

      {/* Conflict Resolution Assistant Modal */}
      <ConflictResolutionModal
        isOpen={isConflictModalOpen && syncConflicts.length > 0}
        conflicts={syncConflicts}
        onResolveConflict={handleResolveSyncConflict}
        onResolveAllConflicts={handleResolveAllSyncConflicts}
        onClose={() => setIsConflictModalOpen(false)}
      />

      {/* Multi-Store Branch Outlets & Inter-Store Stock Transfer Manager Modal */}
      <StoreManagerModal
        isOpen={showStoreManagerModal}
        onClose={() => setShowStoreManagerModal(false)}
        stores={stores}
        products={products}
        stockTransfers={stockTransfers}
        onAddStore={handleAddStore}
        onUpdateStore={handleUpdateStore}
        onDeleteStore={handleDeleteStore}
        onResetDemoStores={handleResetDemoStores}
        activeStoreId={activeStoreId}
        onSelectActiveStore={(id) => {
          setActiveStoreId(id);
          setShowStoreManagerModal(false);
        }}
        onTransferStock={handleTransferStock}
        onUpdateTransferStatus={handleUpdateTransferStatus}
        isShopOwner={isShopOwner}
        isSuperAdmin={isSuperAdmin}
      />

      {/* Restock & Sales History Audit Modal */}
      {selectedHistoryProduct && (
        <ItemHistoryModal
          isOpen={showHistoryModal}
          onClose={() => {
            setShowHistoryModal(false);
            setSelectedHistoryProduct(null);
          }}
          product={products.find((p) => p.id === selectedHistoryProduct.id) || selectedHistoryProduct}
          restockRecords={restockRecords}
          transactions={transactions}
          suppliers={suppliers}
          currentUser={currentUser}
          onAddRestock={handleAddRestockRecord}
          activeStoreId={resolvedSettingsStoreId}
          purchaseOrders={purchaseOrders}
          badStockRecords={badStockRecords}
          customerReturns={customerReturns}
          purchaseReturns={purchaseReturns}
          stockAuditLogs={stockAuditLogs}
          storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        />
      )}

      {/* Batch Barcode Label Printer Utility Modal */}
      <PrintBarcodesUtilityModal
        isOpen={showPrintBarcodesModal}
        onClose={() => setShowPrintBarcodesModal(false)}
        scanLogs={scanLogs}
        products={products}
        storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        preferredFormatId={storeProfile?.preferredLabelSizeId}
        onSelectFormatId={handleSelectPreferredLabelSize}
      />

      {/* Store Manager Dedicated Item Audit Mini-Page Terminal (Scanned via QR Code or Opened Directly) */}
      {auditUrlProduct && (
        <div className="fixed inset-0 z-[3000] bg-slate-950 overflow-y-auto animate-in fade-in duration-200">
          <ItemAuditMiniPage
            product={auditUrlProduct}
            restockRecords={restockRecords}
            transactions={transactions}
            storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
            currentUser={currentUser}
            onBack={() => {
              setAuditUrlProduct(null);
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('itemAudit');
                window.history.replaceState({}, '', url.toString());
              } catch {}
            }}
            onAddRestock={handleAddRestockRecord}
            onAdjustStockQuantity={handleSingleProductStockAdjust}
            stockAuditLogs={stockAuditLogs}
            activeStoreId={resolvedSettingsStoreId}
          />
        </div>
      )}

      {/* AI Worker Assistant Modal */}
      <AIAssistantModal
        isOpen={showAiAssistantModal}
        onClose={() => setShowAiAssistantModal(false)}
        activeStoreName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        workerRole={currentUser.role}
        activeTab={activeTab}
        lowStockCount={lowStockCount}
        totalProductsCount={products.length}
        totalSalesToday={isShopOwner ? todaySales : 0}
        pendingSyncCount={getPendingSyncCount()}
        products={products}
        transactions={isShopOwner ? transactions : []}
        onOpenPredictiveRestock={() => {
          setActiveTab('inventory');
        }}
        onNavigateAction={handleAiQuickNavigate}
      />
      {/* Stock Alert & Daily Digest Email Notification Center Modal */}
      <StockAlertNotificationModal
        isOpen={showStockAlertModal}
        onClose={() => setShowStockAlertModal(false)}
        products={products}
        defaultLowStockThreshold={defaultLowStockThreshold}
        enableRestockAlerts={enableRestockAlerts}
        onRestockClick={(p) => {
          setShowStockAlertModal(false);
          setActiveTab('inventory');
          // Select product or trigger restock modal
          setSelectedHistoryProduct(p);
          setShowHistoryModal(true);
        }}
        onViewInventoryProduct={() => {
          setShowStockAlertModal(false);
          setActiveTab('inventory');
          setInventoryLowStockOnly(true);
        }}
      />
      {/* Role Authorization Modal for Sensitive Operations (Modifying Inventory, Deleting Expenses, Stock Count Adjustment) */}
      <RoleAuthorizationModal request={roleAuthRequest} />

      {/* Daily Automatic Email Backup Modal (Desktop/Laptop Mode) */}
      <DailyEmailBackupModal
        isOpen={showDailyEmailBackupModal}
        onClose={() => setShowDailyEmailBackupModal(false)}
        products={products}
        transactions={transactions}
        customers={customers}
        suppliers={suppliers}
        expenses={expenses}
        cashTransactions={cashTransactions}
        allUsers={allUsers}
        storeId={activeCloudStoreId || getActiveTenantStoreId()}
        storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        accountEmail={firebaseUser?.email || storeProfile?.ownerEmail || cachedCloudSession?.email || ''}
        confirmedBackupEmail={storeProfile?.backupEmail || ''}
        backupEmailConfirmed={Boolean(storeProfile?.backupEmailConfirmed)}
        onConfirmBackupEmail={handleConfirmBackupEmail}
        onNotification={(msg, type) => setBackupBanner({ message: msg, type })}
      />

      {/* Category & Subcategory Management Modal */}
      <CategoryManagerModal
        isOpen={showCategoryManagerModal}
        onClose={() => setShowCategoryManagerModal(false)}
        categories={categories}
        products={products}
        onAddCategory={handleAddCategory}
        onEditCategory={handleEditCategory}
        onDeleteCategory={handleDeleteCategory}
        onAddSubcategory={handleAddSubcategory}
        onEditSubcategory={handleEditSubcategory}
        onDeleteSubcategory={handleDeleteSubcategory}
      />

      {/* Expense Categories Management Modal */}
      <ExpenseCategoryManagerModal
        isOpen={showExpenseCategoryManagerModal}
        onClose={() => setShowExpenseCategoryManagerModal(false)}
        categories={storeExpenseCategories}
        expenses={expenses}
        onAddCategory={handleAddExpenseCategory}
        onRenameCategory={handleRenameExpenseCategory}
        onDeleteCategory={handleDeleteExpenseCategory}
        onRestoreDefaults={handleRestoreDefaultExpenseCategories}
      />

      {/* Push-Style Low Stock Alert Notification (Desktop Mode) */}
      <LowStockPushNotification
        alerts={lowStockPushAlerts}
        onDismiss={(id) => setLowStockPushAlerts((prev) => prev.filter((a) => a.id !== id))}
        onDismissAll={() => setLowStockPushAlerts([])}
        onViewInventory={() => {
          setActiveTab('inventory');
          setInventoryLowStockOnly(true);
        }}
        onOpenStockDigest={() => setShowStockAlertModal(true)}
      />

      {/* Referral Reward / Welcome Toast (Desktop Mode) */}
      {referralRewardToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[260] w-[calc(100%-2rem)] max-w-md bg-slate-900 border border-amber-400/60 text-slate-100 rounded-2xl p-4 shadow-2xl flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <p className="font-extrabold text-white leading-snug">{referralRewardToast.message}</p>
            {referralRewardToast.subtext && (
              <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{referralRewardToast.subtext}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setReferralRewardToast(null);
                setShowPlansModal(true);
              }}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              View My License &amp; Referral Code →
            </button>
          </div>
          <button
            type="button"
            onClick={() => setReferralRewardToast(null)}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Close notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Sale & Edit/Delete Protection Alert Banner (Desktop Mode) */}
      {activityAlertBanner && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[265] w-[calc(100%-2rem)] max-w-md rounded-2xl p-3.5 shadow-2xl border flex items-start gap-3 text-xs ${
            activityAlertBanner.severity === 'danger'
              ? 'bg-rose-950/95 border-rose-500/60 text-rose-100'
              : activityAlertBanner.severity === 'warning'
              ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
              : 'bg-slate-900/95 border-emerald-500/50 text-emerald-100'
          }`}
        >
          <div className="flex-1 min-w-0">
            <div className="font-extrabold">{activityAlertBanner.title}</div>
            <div className="text-[11px] opacity-90 mt-0.5">{activityAlertBanner.message}</div>
            {activityAlertBanner.actionLabel && activityAlertBanner.onAction && (
              <button
                type="button"
                onClick={() => {
                  const fn = activityAlertBanner.onAction;
                  setActivityAlertBanner(null);
                  fn?.();
                }}
                className="mt-2 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition shadow-sm"
              >
                <Lock className="w-3 h-3" />
                <span>{activityAlertBanner.actionLabel}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActivityAlertBanner(null)}
            className="p-1 rounded-lg hover:bg-black/25 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Dismiss alert"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <ShopQrShareModal
        isOpen={showShopQrModal}
        onClose={() => setShowShopQrModal(false)}
        storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        storeId={resolvedSettingsStoreId}
        referralCode={storeProfile?.referralCode}
      />

      <DigitalBusinessCardModal
        isOpen={showBusinessCardModal}
        onClose={() => setShowBusinessCardModal(false)}
        storeName={displayedStoreName}
        storeId={resolvedSettingsStoreId}
        currentUser={currentUser}
        storeProfile={storeProfile}
        onSaveCard={handleSaveBusinessCard}
      />

      <MultiBranchUpgradeModal
        isOpen={showMultiBranchModal}
        onClose={() => setShowMultiBranchModal(false)}
        primaryStoreId={primaryCloudStoreId || (isOwnerAccount ? firebaseUser?.uid || OWNER_PRIMARY_STORE_ID : '')}
        activeBranchStoreId={effectiveCloudStoreId || (isOwnerAccount ? OWNER_PRIMARY_STORE_ID : '')}
        primaryProfile={storeProfile}
        groupBranches={groupBranches}
        activeStoreName={displayedStoreName}
        allUsers={allUsers}
        products={products}
        transactions={transactions}
        expenses={expenses}
        salaryPayouts={salaryPayouts}
        commissionPayouts={commissionPayouts}
        onUpgradeToMultiBranch={handleUpgradeToMultiBranch}
        onCreateBranch={handleCreateBranchInGroup}
        onSwitchBranch={handleSwitchBranchStore}
        onSyncCrossBranchStaff={handleSyncCrossBranchStaff}
        isOwnerAccount={isOwnerAccount}
        isSuperAdmin={isSuperAdmin}
        onOpenPlansPricing={(targetBranch) => {
          setPlansTargetBranch(targetBranch || activeBranchProfile || storeProfile);
          setShowPlansModal(true);
        }}
      />

      <DailyEndOfDaySummaryModal
        isOpen={isShopOwner && show9PmSummaryModal}
        onClose={() => setShow9PmSummaryModal(false)}
        onDismissForToday={() => {
          const now = new Date();
          const key = `rofani_9pm_dismissed_${resolvedSettingsStoreId}_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          safeSetJSON(key, true);
          setShow9PmSummaryModal(false);
        }}
        storeName={stores.find((s) => s.id === activeStoreId)?.name || storeProfile?.storeName || 'Rofani POS'}
        transactions={isShopOwner ? transactions : []}
        expenses={isShopOwner ? expenses : []}
        restockRecords={restockRecords}
        canViewProfit={isShopOwner && canViewGrossProfit(currentUser)}
      />

      <WhatsAppTemplatesModal
        isOpen={showWhatsAppTemplatesModal}
        onClose={() => setShowWhatsAppTemplatesModal(false)}
        storeName={displayedStoreName}
        transactions={transactions}
        expenses={expenses}
        customers={customers}
        products={products}
      />

      <BulkCustomerSmsModal
        isOpen={showBulkSmsModal}
        onClose={() => setShowBulkSmsModal(false)}
        storeId={effectiveCloudStoreId || getActiveTenantStoreId()}
        storeName={displayedStoreName}
        customers={customers}
        transactions={transactions}
      />

      <CalculatorConverterSuiteModal
        isOpen={showDrawerCalculatorModal}
        onClose={() => setShowDrawerCalculatorModal(false)}
        onUseInPos={() => {
          setShowDrawerCalculatorModal(false);
          setActiveTab('pos');
        }}
      />

      <OwnerPinPromptModal
        isOpen={showOwnerPinUnlockModal}
        onClose={() => {
          setShowOwnerPinUnlockModal(false);
          setPendingOwnerUnlockTab(null);
        }}
        onAuthorized={handleOwnerPinUnlockAuthorized}
        allUsers={allUsers}
        masterPin={masterPin}
        title={ownerPinUnlockMode === 'temp_peek' ? 'Owner PIN Verification' : 'Switch to Owner PIN'}
        description={
          ownerPinUnlockMode === 'temp_peek'
            ? `Enter the Store Owner / Admin PIN to temporarily view this screen. Your signed-in worker (${currentUser?.name || 'Worker'}) stays active.`
            : 'Enter the Store Owner / Admin PIN to switch this terminal into Owner/Admin mode without clearing offline data.'
        }
        confirmLabel={ownerPinUnlockMode === 'temp_peek' ? 'Verify & Open' : 'Unlock Owner Mode'}
      />

      {/* Automatic Camera Authorization on App Launch */}
      <CameraStartupPrompt />

      {/* Subtle 2-second quiet background auto-sync confirmation toast */}
      {autoSyncToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 sm:bottom-5 left-1/2 -translate-x-1/2 z-[180] pointer-events-none px-3.5 py-2 rounded-full bg-slate-950/95 border border-emerald-500/50 text-emerald-300 shadow-2xl backdrop-blur flex items-center gap-1.5 text-xs font-semibold print:hidden"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{autoSyncToast}</span>
        </div>
      )}
    </div>
    </CurrencyProvider>
    </LanguageProvider>
  );
}
