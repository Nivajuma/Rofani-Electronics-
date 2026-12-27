import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Settings,
  Search,
  Building2,
  CreditCard,
  Printer,
  Users,
  Bell,
  UserCheck,
  Package,
  Coins,
  ChevronRight,
  X,
  Plus,
  Save,
  Check,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  KeyRound,
  RefreshCw,
  Database,
  QrCode,
  Eye,
  EyeOff,
  Fingerprint,
  GitBranch,
  Lock,
  Phone,
  Mail,
  ArrowRightLeft,
  ChevronDown,
  AlertCircle,
  Briefcase,
  Layers,
  Globe,
  Tag,
  AlertTriangle,
  HardDrive,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Upload,
  Image as ImageIcon,
  ReceiptText,
  Palette,
  Sun,
  Moon,
  Monitor,
  LayoutGrid,
  ZoomIn,
  Smartphone,
  PanelLeft,
  PanelLeftClose,
  Maximize2,
} from 'lucide-react';
import { Product, Customer, Supplier, Transaction, Expense, AttendanceRecord, User, StoreLocation, Role, WorkerPermissions, WorkerFinancialPermissions, BusinessTypeId, ShopFeaturesConfig, StoreSubscriptionProfile } from '../../types';
import {
  BUSINESS_TYPES,
  DEFAULT_BUSINESS_TYPE,
  getCombinedBusinessTypeExperience,
  normalizeBusinessTypesList,
  normalizeCustomBusinessLines,
} from '../../utils/businessTypes';
import { AppLanguageCode, SUPPORTED_LANGUAGES, useI18n } from '../../utils/i18n';
import { StoreCurrencyCode, STORE_CURRENCIES, useCurrency } from '../../utils/currency';
import {
  safeGetJSON,
  safeSetJSON,
  getLocalStorageUsageStats,
  clearTransientLocalCaches,
  offloadHeavyLocalStorageToIDB,
  STORAGE_QUOTA_WARNING_EVENT,
  STORAGE_USAGE_UPDATED_EVENT,
} from '../../utils/safeStorage';
import {
  getScopedSettingKey,
  isPlaceholderStoreName,
  loadUnifiedStoreSettings,
  saveUnifiedStoreSettingsLocal,
} from '../../utils/storeSettings';
import {
  saveUserToCloud,
  deleteUserFromCloud,
  syncAllWorkersToCloudAccess,
  isLegacyRofaniStoreBrand,
} from '../../lib/cloudSync';
import { isSuperAdminEmail } from '../../lib/firebase';
import { optimizeImageFile } from '../../utils/imageOptimizer';
import { findDuplicateWorker } from '../../utils/deduplicate';
import { APP_BUILD_ID, APP_VERSION_TAG } from '../../utils/appVersion';
import { ItemSettingsView } from './ItemSettingsView';
import { GeneralSettingsView } from './GeneralSettingsView';
import { PrintAndTaxSettingsView } from './PrintAndTaxSettingsView';
import { TransactionSettingsView } from './TransactionSettingsView';
import { ShopControlsSettingsView } from './ShopControlsSettingsView';
import { ShopFeaturesPanel } from './ShopFeaturesPanel';
import { CompanyOnlineStoreSettingsCard, CompanyCustomizationPayload } from './CompanyOnlineStoreSettingsCard';
import { StorageAnalyzerTab } from './StorageAnalyzerTab';
import {
  getPrintAndTaxStorageKey,
  loadShopFeatures,
  normalizeShopFeatures,
  syncShopFeaturesToModuleSettings,
} from '../../utils/shopFeatures';
import { AssignedRolesPermissionsSection } from '../Auth/AssignedRolesPermissionsSection';
import { FinancialPermissionsEditor } from '../Auth/FinancialPermissionsEditor';
import {
  ADMIN_FINANCIAL_PERMISSIONS,
  DEFAULT_EMPTY_PERMISSIONS,
  DEFAULT_FINANCIAL_PERMISSIONS,
  DEFAULT_ROLE_WORKER_PERMISSIONS,
  formatRoleDisplayLabel,
  getCombinedPermissionsForRoles,
  getUserRoles,
  getWorkerFinancialPermissions,
  getWorkerPermissions,
  isProtectedOwnerAccount,
  isShopOwnerRole,
  syncLegacyPermissionsWithFinancial,
} from '../../utils/permissions';

interface SettingsDashboardViewProps {
  products: Product[];
  categories: any[];
  customers: Customer[];
  suppliers: Supplier[];
  transactions: Transaction[];
  expenses: Expense[];
  attendanceRecords: AttendanceRecord[];
  allUsers: User[];
  onAddUser?: (newUser: User) => void;
  onUpdateUser?: (updatedUser: User) => void;
  onDeleteUser?: (userId: string) => void;
  stores?: StoreLocation[];
  activeStoreId?: string;
  activeStoreName?: string;
  onOpenStoreManager?: () => void;
  onImportData: (data: any) => void;
  displayTheme?: 'light' | 'dark' | 'contrast';
  onChangeDisplayTheme?: (theme: 'light' | 'dark' | 'contrast') => void;
  fontScale?: 'normal' | 'large';
  onChangeFontScale?: (scale: 'normal' | 'large') => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenCloudSync?: () => void;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<any> | void;
  onOpenDataManagement?: () => void;
  onExportFullBackup?: () => void;
  onOpenEmailBackup?: () => void;
  deviceFormat?: 'computer' | 'phone';
  onChangeDeviceFormat?: (format: 'computer' | 'phone') => void;
  requirePinOnStartup?: boolean;
  onToggleRequirePinOnStartup?: (require: boolean) => void;
  masterPin?: string;
  onUpdateMasterPin?: (newPin: string) => Promise<void> | void;
  onLockNow?: () => void;
  onOpenAuditLogs?: () => void;
  onOpenCategoryManager?: () => void;
  onOpenExpenseCategoryManager?: () => void;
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
  onOpenShopQrShare?: () => void;
  onPreview9PmSummary?: () => void;
  accountEmail?: string;
  ownerPhone?: string;
  ownerDisplayName?: string;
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
  confirmedBackupEmail?: string;
  onConfirmBackupEmail?: (
    email: string,
    autoBackupEnabled?: boolean,
    scheduledTime?: string
  ) => Promise<void> | void;
  storeFeatures?: ShopFeaturesConfig;
  onUpdateShopFeatures?: (features: ShopFeaturesConfig) => Promise<void> | void;
  onUpdateCompanySettings?: (payload: CompanyCustomizationPayload) => Promise<void> | void;
  offersCount?: number;
  stockAuditsCount?: number;
  badStockCount?: number;
  cameraPermissionsSlot?: React.ReactNode;
  dataSyncSection?: React.ReactNode;
  dataSyncSectionBadge?: string;
  openDataSectionSignal?: number;
  openStorageAnalyzerSignal?: number;
}

type SettingCategoryKey =
  | 'general'
  | 'transaction'
  | 'shop_controls'
  | 'print_tax'
  | 'users'
  | 'reminders'
  | 'party'
  | 'inventory'
  | 'expense_categories';

export const PERMISSION_CATEGORIES = [
  {
    category: '👥 Staff & Business Management',
    permissions: [
      'Can manage workers & roles',
      'Can view staff commissions & performance',
      'Can modify app general settings',
      'Can manage store locations & multi-branch transfer'
    ]
  },
  {
    category: '🛍️ Sales & Checkout Operations',
    permissions: [
      'Can make sales',
      'Can make / manage customers orders',
      'Can update sales order status',
      'View total sales amount',
      'Can view and manage customers',
      'Can reprint receipt',
      'Can enable sales commission',
      'Can give discounts & price overrides',
      'Can give unlimited discounts (>10%)',
      'Can preview receipt',
      'Can void/cancel ongoing receipt'
    ]
  },
  {
    category: '📦 Inventory & Stock Controls',
    permissions: [
      'Can add stock in',
      'Can add new products',
      'Can view stock balance',
      'Can view items out of stock',
      'Can count and update stock balance',
      'Can add bad stock / damage write-offs',
      'Can generate & print barcodes/QR labels',
      'Can return stocks',
      'Can create offers & promotions'
    ]
  },
  {
    category: '🚚 Suppliers & Purchasing',
    permissions: [
      'Can make/manage orders to suppliers',
      'Can view and manage suppliers/parties',
      'Can process purchase receipts & supplier bills'
    ]
  },
  {
    category: '💰 Finance, Expenses & Tax Compliance',
    permissions: [
      'Can add expenses',
      'Can view financial reports & analytics',
      'Can access loan & bank statements',
      'Can view profit margins & COGS',
      'Can perform KRA TOT/VAT tax filings & report export'
    ]
  },
  {
    category: '⚡ Audit & System Overrides',
    permissions: [
      'Can edit daily entries',
      'Can delete daily entries',
      'Can backdate entries'
    ]
  }
];

export const ALL_AVAILABLE_PERMISSIONS = PERMISSION_CATEGORIES.flatMap(c => c.permissions);

export const PERMISSION_LABEL_TO_KEY: Record<string, keyof WorkerPermissions> = {
  'Can make sales': 'canMakeSales',
  'Can make / manage customers orders': 'canManageCustomerOrders',
  'Can update sales order status': 'canUpdateSalesOrderStatus',
  'View total sales amount': 'canViewTotalSalesAmount',
  'Can view and manage customers': 'canViewManageCustomers',
  'Can reprint receipt': 'canReprintReceipt',
  'Can enable sales commission': 'canEnableSalesCommission',
  'Can add stock in': 'canAddStockIn',
  'Can make/manage orders to suppliers': 'canManageSupplierOrders',
  'Can view and manage suppliers/parties': 'canViewManageSupplies',
  'Can add bad stock / damage write-offs': 'canAddBadStock',
  'Can add new products': 'canAddNewProducts',
  'Can create offers & promotions': 'canCreateOffers',
  'Can view stock balance': 'canViewStockBalance',
  'Can view items out of stock': 'canViewOutOfStock',
  'Can count and update stock balance': 'canCountUpdateStockBalance',
  'Can add expenses': 'canAddExpenses',
  'Can give discounts & price overrides': 'canGiveDiscounts',
  'Can give unlimited discounts (>10%)': 'canGiveUnlimitedDiscounts',
  'Can edit daily entries': 'canEditDailyEntries',
  'Can delete daily entries': 'canDeleteDailyEntries',
  'Can backdate entries': 'canBackdateEntries',
  'Can return stocks': 'canReturnStocks',
  'Can generate & print barcodes/QR labels': 'canGenerateBarcode',
  'Can preview receipt': 'canPreviewReceipt',
};

// Robust helper to extract active permission strings for any worker
export const getWorkerPermissionStrings = (u: User): string[] => {
  const result = new Set<string>();

  // 1. If worker has u.permissions object
  if (u.permissions && typeof u.permissions === 'object' && !Array.isArray(u.permissions)) {
    Object.entries(u.permissions).forEach(([k, val]) => {
      if (val === true) {
        for (const [lbl, key] of Object.entries(PERMISSION_LABEL_TO_KEY)) {
          if (key === k) {
            result.add(lbl);
          }
        }
        if (ALL_AVAILABLE_PERMISSIONS.includes(k)) {
          result.add(k);
        }
      }
    });
  }

  // 2. If u.permissions is array of strings
  if (Array.isArray(u.permissions)) {
    u.permissions.forEach((p) => {
      if (typeof p === 'string' && p.trim()) result.add(p);
    });
  }

  // 3. Inspect user roles and assigned roles
  const combinedRoles = [...(u.roles || []), ...(u.assignedRoles || [])];
  combinedRoles.forEach((r) => {
    if (typeof r === 'string') {
      if (ALL_AVAILABLE_PERMISSIONS.includes(r)) {
        result.add(r);
      }
      if (r === 'Admin') {
        ALL_AVAILABLE_PERMISSIONS.forEach((p) => result.add(p));
      } else if (r === 'Manager') {
        [
          'Can make sales',
          'Can view and manage customers',
          'Can give discounts & price overrides',
          'Can preview receipt',
          'Can add stock in',
          'Can view items out of stock',
          'Can add expenses',
          'Can view staff commissions & performance'
        ].forEach((p) => result.add(p));
      } else if (r === 'Cashier' || r === 'Sales Role') {
        [
          'Can make sales',
          'Can give discounts & price overrides',
          'Can preview receipt',
          'Can view and manage customers'
        ].forEach((p) => result.add(p));
      } else if (r === 'Inventory Staff' || r === 'Stock Ins Role' || r === 'Stock Setup Role') {
        [
          'Can add stock in',
          'Can add new products',
          'Can view items out of stock',
          'Can count and update stock balance',
          'Can generate & print barcodes/QR labels'
        ].forEach((p) => result.add(p));
      }
    }
  });

  // 4. Fallback defaults by role if still empty
  if (result.size === 0) {
    if (u.role === 'Admin') {
      ALL_AVAILABLE_PERMISSIONS.forEach((p) => result.add(p));
    } else if (u.role === 'Manager') {
      [
        'Can make sales',
        'Can view and manage customers',
        'Can give discounts & price overrides',
        'Can preview receipt',
        'Can add stock in',
        'Can view items out of stock'
      ].forEach((p) => result.add(p));
    } else if (u.role === 'Inventory Staff') {
      [
        'Can add stock in',
        'Can add new products',
        'Can view items out of stock',
        'Can count and update stock balance'
      ].forEach((p) => result.add(p));
    } else {
      [
        'Can make sales',
        'Can give discounts & price overrides',
        'Can preview receipt'
      ].forEach((p) => result.add(p));
    }
  }

  return Array.from(result);
};

// Safe Permission Helper Check
const hasPermission = (permissionsList: any, permId: string): boolean => {
  if (!Array.isArray(permissionsList)) {
    if (typeof permissionsList === 'string' && permissionsList.trim() !== '') {
      return permissionsList === permId;
    }
    return false;
  }
  return permissionsList.includes(permId);
};

export const SettingsDashboardView: React.FC<SettingsDashboardViewProps> = ({
  products,
  customers,
  suppliers,
  transactions,
  expenses,
  allUsers,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  stores = [],
  activeStoreId,
  activeStoreName = 'Rofani POS',
  onOpenStoreManager,
  displayTheme = 'dark',
  onChangeDisplayTheme,
  fontScale = 'normal',
  onChangeFontScale,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onOpenCloudSync,
  onTriggerSync,
  onOpenDataManagement,
  onExportFullBackup,
  onOpenEmailBackup,
  deviceFormat = 'computer',
  onChangeDeviceFormat,
  requirePinOnStartup = true,
  onToggleRequirePinOnStartup,
  masterPin = '',
  onUpdateMasterPin,
  onLockNow,
  onOpenAuditLogs,
  onOpenCategoryManager,
  onOpenExpenseCategoryManager,
  storeKraPin,
  onUpdateStoreKraPin,
  onUpdateStoreName,
  storePhoneValue,
  onUpdateStorePhone,
  paybillTillNumber = '',
  onUpdatePaybillTillNumber,
  onSaveStoreIdentity,
  onRefreshStoreSettings,
  onOpenShopQrShare,
  onPreview9PmSummary,
  accountEmail = '',
  ownerPhone = '',
  ownerDisplayName = '',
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
  storeProfile,
  confirmedBackupEmail,
  onConfirmBackupEmail,
  storeFeatures,
  onUpdateShopFeatures,
  onUpdateCompanySettings,
  offersCount = 0,
  stockAuditsCount = 0,
  badStockCount = 0,
  cameraPermissionsSlot,
  dataSyncSection,
  dataSyncSectionBadge,
  openDataSectionSignal = 0,
  openStorageAnalyzerSignal = 0,
}) => {
  const canEditStoreSettings = isShopOwner ?? (currentUser ? isShopOwnerRole(currentUser) : false);
  const isOwnerOrSuperAdmin = Boolean(
    canEditStoreSettings || isSuperAdmin || isSuperAdminEmail(accountEmail)
  );
  const resolvedSettingsStoreId = (activeStoreId || storeProfile?.id || 'default').trim() || 'default';
  const scopedKey = (base: string) => getScopedSettingKey(base, resolvedSettingsStoreId);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeSubPanel, setActiveSubPanel] = useState<SettingCategoryKey | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [storageSaveWarning, setStorageSaveWarning] = useState<string | null>(null);
  const [storageCleanupFeedback, setStorageCleanupFeedback] = useState<string | null>(null);
  const [storageNonce, setStorageNonce] = useState(0);
  const [showStorageAnalyzerModal, setShowStorageAnalyzerModal] = useState(false);
  const [customBusinessLineDraft, setCustomBusinessLineDraft] = useState('');
  const [savingBusinessLines, setSavingBusinessLines] = useState(false);

  const selectedBusinessTypes = useMemo(
    () => normalizeBusinessTypesList(businessTypes, businessType),
    [businessTypes, businessType]
  );
  const selectedCustomBusinessLines = useMemo(
    () => normalizeCustomBusinessLines(customBusinessLines),
    [customBusinessLines]
  );
  const combinedBusinessExp = useMemo(
    () =>
      getCombinedBusinessTypeExperience(
        selectedBusinessTypes,
        selectedCustomBusinessLines,
        businessType
      ),
    [selectedBusinessTypes, selectedCustomBusinessLines, businessType]
  );

  useEffect(() => {
    const bump = () => setStorageNonce((n) => n + 1);
    const onQuota = (e: Event) => {
      bump();
      const key = (e as CustomEvent<{ key?: string }>)?.detail?.key;
      setStorageSaveWarning(
        `Browser storage quota reached${key ? ` while saving (${key})` : ''}. Clean temporary caches or export a backup so future edits never fail silently.`
      );
    };
    window.addEventListener('storage', bump);
    window.addEventListener(STORAGE_USAGE_UPDATED_EVENT, bump);
    window.addEventListener(STORAGE_QUOTA_WARNING_EVENT, onQuota);
    return () => {
      window.removeEventListener('storage', bump);
      window.removeEventListener(STORAGE_USAGE_UPDATED_EVENT, bump);
      window.removeEventListener(STORAGE_QUOTA_WARNING_EVENT, onQuota);
    };
  }, []);

  const storageStats = useMemo(() => getLocalStorageUsageStats(), [storageNonce]);

  // 4 Unified Collapsible Sections + Global Expand All / Collapse All
  const [sectionsExpanded, setSectionsExpanded] = useState<boolean | null>(true);
  const [sectionIdentityOpen, setSectionIdentityOpen] = useState(true);
  const [sectionLocaleOpen, setSectionLocaleOpen] = useState(true);
  const [sectionFeaturesOpen, setSectionFeaturesOpen] = useState(true);
  const [sectionDataOpen, setSectionDataOpen] = useState(true);

  const handleSetAllSectionsExpanded = (expand: boolean) => {
    setSectionsExpanded(expand);
    setSectionIdentityOpen(expand);
    setSectionLocaleOpen(expand);
    setSectionFeaturesOpen(expand);
    setSectionDataOpen(expand);
  };

  useEffect(() => {
    if (searchQuery.trim()) {
      handleSetAllSectionsExpanded(true);
    }
  }, [searchQuery]);

  useEffect(() => {
    if (openDataSectionSignal > 0) {
      setSectionDataOpen(true);
    }
  }, [openDataSectionSignal]);

  useEffect(() => {
    if (openStorageAnalyzerSignal > 0) {
      setShowStorageAnalyzerModal(true);
    }
  }, [openStorageAnalyzerSignal]);

  const activeStoreLocationObj = useMemo(
    () => stores.find((s) => s.id === activeStoreId) || stores[0],
    [stores, activeStoreId]
  );

  const initialUnified = useMemo(
    () => loadUnifiedStoreSettings(resolvedSettingsStoreId, storeProfile, activeStoreLocationObj),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resolvedSettingsStoreId]
  );

  // Unified Section 1 Shop Identity & Branding local draft inputs
  const [identityDirty, setIdentityDirty] = useState(false);
  const [identityShopName, setIdentityShopName] = useState(() => {
    const candidate =
      (activeStoreName && !isPlaceholderStoreName(activeStoreName) ? activeStoreName : '') ||
      initialUnified.storeName ||
      activeStoreName ||
      'Rofani POS';
    return isLegacyRofaniStoreBrand(candidate) ? 'Rofani POS' : candidate;
  });
  const [identityPhone, setIdentityPhone] = useState(
    () => (storePhoneValue || storeProfile?.phone || ownerPhone || initialUnified.phone || '').trim()
  );
  const [identityPaybill, setIdentityPaybill] = useState(
    () => (paybillTillNumber || initialUnified.paybillTillNumber || '').trim()
  );
  const [identityKraPin, setIdentityKraPin] = useState(
    () => (storeKraPin || initialUnified.kraPin || '').trim().toUpperCase()
  );
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityLogoError, setIdentityLogoError] = useState<string | null>(null);
  const identityLogoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIdentityDirty(false);
    void Promise.resolve(onRefreshStoreSettings?.(false)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedSettingsStoreId]);

  useEffect(() => {
    if (identityDirty) return;
    const unified = loadUnifiedStoreSettings(resolvedSettingsStoreId, storeProfile, activeStoreLocationObj);
    const candidateName =
      (activeStoreName && !isPlaceholderStoreName(activeStoreName) ? activeStoreName.trim() : '') ||
      unified.storeName ||
      (activeStoreName ? activeStoreName.trim() : '');
    if (candidateName) {
      const normalized = isLegacyRofaniStoreBrand(candidateName) ? 'Rofani POS' : candidateName;
      setIdentityShopName((prev) => {
        if (isPlaceholderStoreName(normalized) && prev && !isPlaceholderStoreName(prev)) {
          return prev;
        }
        return normalized;
      });
    }

    const candidatePhone = (
      storePhoneValue ||
      storeProfile?.phone ||
      storeProfile?.storeSettings?.phone ||
      ownerPhone ||
      unified.phone ||
      ''
    ).trim();
    if (candidatePhone) {
      setIdentityPhone(candidatePhone);
    }

    const candidatePaybill = (paybillTillNumber || unified.paybillTillNumber || '').trim();
    if (candidatePaybill) {
      setIdentityPaybill(candidatePaybill);
    }

    const candidatePin = (storeKraPin || unified.kraPin || '').trim().toUpperCase();
    if (candidatePin) {
      setIdentityKraPin(candidatePin);
    }
  }, [
    identityDirty,
    resolvedSettingsStoreId,
    activeStoreName,
    storePhoneValue,
    storeProfile,
    ownerPhone,
    paybillTillNumber,
    storeKraPin,
    activeStoreLocationObj,
  ]);

  const resolvedFeatures = useMemo(
    () =>
      storeFeatures
        ? normalizeShopFeatures(storeFeatures)
        : loadShopFeatures(resolvedSettingsStoreId),
    [storeFeatures, resolvedSettingsStoreId]
  );

  // Account & Security Card state
  const [isPasswordFormOpen, setIsPasswordFormOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isUpdatingBiometric, setIsUpdatingBiometric] = useState(false);

  // Change Master / Owner PIN card state (4 to 6 numeric digits, owner/super-admin only)
  const [masterPinDraft, setMasterPinDraft] = useState('');
  const [confirmMasterPinDraft, setConfirmMasterPinDraft] = useState('');
  const [showMasterPinDraft, setShowMasterPinDraft] = useState(false);
  const [showConfirmMasterPinDraft, setShowConfirmMasterPinDraft] = useState(false);
  const [masterPinFormError, setMasterPinFormError] = useState<string | null>(null);
  const [isSavingMasterPin, setIsSavingMasterPin] = useState(false);

  const triggerNotify = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  const handleSaveMasterPinForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerOrSuperAdmin) return;
    setMasterPinFormError(null);
    const cleanNew = masterPinDraft.replace(/\s+/g, '').trim();
    const cleanConfirm = confirmMasterPinDraft.replace(/\s+/g, '').trim();

    if (!/^\d{4,6}$/.test(cleanNew)) {
      setMasterPinFormError('New Master PIN must be 4 to 6 numeric digits (0-9).');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setMasterPinFormError('New Master PIN and Confirm New Master PIN do not match.');
      return;
    }

    setIsSavingMasterPin(true);
    try {
      safeSetJSON('retail_pos_master_pin', cleanNew);
      safeSetJSON('rofani_app_pin', cleanNew);
      if (onUpdateMasterPin) {
        await onUpdateMasterPin(cleanNew);
      }
      setMasterPinDraft('');
      setConfirmMasterPinDraft('');
      setShowMasterPinDraft(false);
      setShowConfirmMasterPinDraft(false);
      triggerNotify('Master PIN saved & synced across your store devices!');
    } catch (err: any) {
      setMasterPinFormError(
        err?.message || 'Failed to save Master PIN to Cloud Firestore. Please check your internet connection.'
      );
    } finally {
      setIsSavingMasterPin(false);
    }
  };

  const renderChangeMasterPinCard = (context: 'settings' | 'users') => {
    if (!isOwnerOrSuperAdmin) return null;
    const hasActiveMasterPin = Boolean((masterPin || '').trim().length >= 4);
    const idPrefix = context === 'users' ? 'users-modal' : 'store-settings';

    return (
      <div
        id={`card-change-master-pin-${idPrefix}`}
        className="bg-slate-900 border border-amber-500/35 rounded-2xl p-4 sm:p-5 shadow-lg space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-extrabold text-sm text-white">Change Master / Owner PIN</h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    hasActiveMasterPin
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                  }`}
                >
                  {hasActiveMasterPin ? 'Active Master PIN Set (••••)' : 'No Custom Master PIN Set'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                Set a 4 to 6 digit Master PIN for store owner overrides and lock-screen access. Saving immediately replaces and invalidates any previous or default PIN across connected worker devices.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveMasterPinForm} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`input-new-master-pin-${idPrefix}`}
                className="block text-[11px] font-bold text-slate-300 mb-1"
              >
                New Master PIN (4 to 6 digits)
              </label>
              <div className="relative">
                <input
                  id={`input-new-master-pin-${idPrefix}`}
                  type={showMasterPinDraft ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  value={masterPinDraft}
                  onChange={(e) => {
                    setMasterPinFormError(null);
                    setMasterPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="Enter 4–6 digits"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl pl-3 pr-9 py-2.5 text-xs font-mono tracking-widest text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowMasterPinDraft((v) => !v)}
                  aria-label={showMasterPinDraft ? 'Hide new Master PIN' : 'Show new Master PIN'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showMasterPinDraft ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor={`input-confirm-master-pin-${idPrefix}`}
                className="block text-[11px] font-bold text-slate-300 mb-1"
              >
                Confirm New Master PIN
              </label>
              <div className="relative">
                <input
                  id={`input-confirm-master-pin-${idPrefix}`}
                  type={showConfirmMasterPinDraft ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  value={confirmMasterPinDraft}
                  onChange={(e) => {
                    setMasterPinFormError(null);
                    setConfirmMasterPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="Re-enter 4–6 digits"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl pl-3 pr-9 py-2.5 text-xs font-mono tracking-widest text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmMasterPinDraft((v) => !v)}
                  aria-label={showConfirmMasterPinDraft ? 'Hide confirm Master PIN' : 'Show confirm Master PIN'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showConfirmMasterPinDraft ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {masterPinFormError && (
            <div className="bg-rose-950/80 border border-rose-500/50 text-rose-200 text-[11px] px-3 py-2 rounded-xl flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{masterPinFormError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Syncs immediately to Cloud Firestore &amp; worker terminals</span>
            </span>
            <button
              type="submit"
              id={`btn-save-master-pin-${idPrefix}`}
              disabled={isSavingMasterPin || !masterPinDraft || !confirmMasterPinDraft}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingMasterPin ? 'Saving Master PIN...' : 'Save Master PIN'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  };

  // Staff Users State synchronized with App allUsers and pos_store_staff_users
  const [localStaffUsers, setLocalStaffUsers] = useState<User[]>(() => {
    if (Array.isArray(allUsers)) return allUsers;
    const fromStorage =
      safeGetJSON<User[]>('pos_store_staff_users', null) ||
      safeGetJSON<User[]>('retail_pos_users', null);
    return Array.isArray(fromStorage) ? fromStorage : [];
  });

  const [dirtyInlineWorkerIds, setDirtyInlineWorkerIds] = useState<Record<string, boolean>>({});
  const dirtyInlineWorkerIdsRef = useRef<Record<string, boolean>>({});
  dirtyInlineWorkerIdsRef.current = dirtyInlineWorkerIds;

  useEffect(() => {
    if (allUsers && allUsers.length > 0) {
      setLocalStaffUsers((prev) => {
        const dirtyMapState = dirtyInlineWorkerIdsRef.current;
        const dirtyIds = Object.keys(dirtyMapState);
        if (dirtyIds.length === 0) return allUsers;
        const dirtyMap = new Map(
          prev.filter((u) => dirtyMapState[u.id]).map((u) => [u.id, u])
        );
        return allUsers.map((u) => dirtyMap.get(u.id) || u);
      });
    }
  }, [allUsers]);

  const effectiveWorkerCloudStoreId =
    (activeStoreId || (resolvedSettingsStoreId !== 'default' ? resolvedSettingsStoreId : '') || '').trim() || undefined;

  // Worker Modal state for Add/Edit
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState('');
  const [workerUsername, setWorkerUsername] = useState('');
  const [workerAccountType, setWorkerAccountType] = useState('Cashier');
  const [workerPhone, setWorkerPhone] = useState('');
  const [workerEmail, setWorkerEmail] = useState('');
  const [workerStatus, setWorkerStatus] = useState<'active' | 'inactive'>('active');
  const [workerRole, setWorkerRole] = useState<Role>('Cashier');
  const [workerRoles, setWorkerRoles] = useState<Role[]>(['Cashier']);
  const [workerCommission, setWorkerCommission] = useState<number>(3);
  const [workerPin, setWorkerPin] = useState('');
  const [workerPinError, setWorkerPinError] = useState<string | null>(null);
  const [isSavingWorker, setIsSavingWorker] = useState(false);
  const [isSavingDirectory, setIsSavingDirectory] = useState(false);
  const [workerPermsObj, setWorkerPermsObj] = useState<WorkerPermissions>({
    ...DEFAULT_ROLE_WORKER_PERMISSIONS.Cashier,
  });
  const [workerFinancialPermsObj, setWorkerFinancialPermsObj] = useState<WorkerFinancialPermissions>({
    ...DEFAULT_FINANCIAL_PERMISSIONS,
  });
  const [workerSearchQuery, setWorkerSearchQuery] = useState('');
  const [workerPendingDelete, setWorkerPendingDelete] = useState<{ id: string; name: string } | null>(null);

  const createUniquePin = (excludeWorkerId?: string | null): string => {
    const usedPins = new Set(
      localStaffUsers
        .filter((u) => !excludeWorkerId || u.id !== excludeWorkerId)
        .map((u) => String(u.pin || '').trim())
        .filter(Boolean)
    );
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = Math.floor(1000 + Math.random() * 9000).toString();
      if (!usedPins.has(candidate)) return candidate;
    }
    return Math.floor(1000 + Math.random() * 9000).toString();
  };

  const generateRandomPin = () => {
    const randomPin = createUniquePin(editingWorkerId);
    setWorkerPin(randomPin);
    setWorkerPinError(null);
    triggerNotify(`Generated unique 4-digit PIN: ${randomPin}`);
  };

  const handleOpenAddWorker = () => {
    setEditingWorkerId(null);
    setWorkerName('');
    setWorkerUsername('');
    setWorkerAccountType('Cashier');
    setWorkerPhone('');
    setWorkerEmail('');
    setWorkerStatus('active');
    setWorkerRole('Cashier');
    setWorkerRoles(['Cashier']);
    setWorkerCommission(3);
    setWorkerPin(createUniquePin(null));
    setWorkerPinError(null);
    setWorkerPermsObj({ ...DEFAULT_ROLE_WORKER_PERMISSIONS.Cashier });
    setWorkerFinancialPermsObj({ ...DEFAULT_FINANCIAL_PERMISSIONS });
    setWorkerModalOpen(true);
  };

  const handleOpenEditWorker = (u: User) => {
    const resolvedStatus: 'active' | 'inactive' =
      u.status === 'inactive' || u.isActive === false ? 'inactive' : 'active';
    setEditingWorkerId(u.id);
    setWorkerName(u.name || '');
    setWorkerUsername(u.username || '');
    setWorkerAccountType(u.accountType || u.role || 'Cashier');
    setWorkerPhone(u.phone || '');
    setWorkerEmail(u.email || '');
    setWorkerStatus(resolvedStatus);
    setWorkerRole(u.role || 'Cashier');
    setWorkerRoles(getUserRoles(u));
    setWorkerCommission(u.commissionRate ?? 3);
    setWorkerPin((u.pin || '').trim());
    setWorkerPinError(null);
    setWorkerPermsObj(getWorkerPermissions(u));
    setWorkerFinancialPermsObj(getWorkerFinancialPermissions(u));
    setWorkerModalOpen(true);
  };

  const persistWorkerListLocally = (nextList: User[]) => {
    safeSetJSON('pos_store_staff_users', nextList);
    safeSetJSON('retail_pos_users', nextList);
  };

  const commitWorkerUpdates = async (targets: User[], notifyLabel?: string) => {
    if (targets.length === 0) {
      triggerNotify(notifyLabel || 'Worker saved locally — tap Sync to upload!');
      return;
    }
    const stampedTargets = targets.map((target) => {
      const nextStatus: 'active' | 'inactive' =
        target.status === 'inactive' || target.isActive === false ? 'inactive' : 'active';
      return {
        ...target,
        status: nextStatus,
        isActive: nextStatus === 'active',
        updatedAt: new Date().toISOString(),
      };
    });

    let nextSnapshot: User[] = localStaffUsers;
    setLocalStaffUsers((prev) => {
      const targetMap = new Map(stampedTargets.map((item) => [item.id, item]));
      const nextList = prev.map((u) => targetMap.get(u.id) || u);
      persistWorkerListLocally(nextList);
      nextSnapshot = nextList;
      return nextList;
    });

    for (const workerRecord of stampedTargets) {
      if (onUpdateUser) {
        onUpdateUser(workerRecord);
      }
    }

    // Worker changes are queued locally by App.tsx and uploaded in 1 batch when the user taps Sync.

    setDirtyInlineWorkerIds((prev) => {
      const copy = { ...prev };
      stampedTargets.forEach((t) => {
        delete copy[t.id];
      });
      return copy;
    });

    triggerNotify(
      notifyLabel ||
        (stampedTargets.length === 1
          ? `Worker saved — "${stampedTargets[0].name}" updated!`
          : `Worker saved — ${stampedTargets.length} staff profiles updated!`)
    );
  };

  const handleInlineUserRolesChange = (
    targetUser: User,
    next: {
      roles: Role[];
      permissions: WorkerPermissions;
      primaryRole: Role;
      financialPermissions?: WorkerFinancialPermissions;
    }
  ) => {
    const isOwner = isProtectedOwnerAccount(targetUser);
    const cleanRoles = next.roles.filter((r) => r !== 'Custom');
    const finalRoles =
      isOwner && !cleanRoles.includes('Admin')
        ? (['Admin', ...cleanRoles] as Role[])
        : cleanRoles;
    const finalPrimary: Role = finalRoles.includes('Admin')
      ? 'Admin'
      : next.primaryRole || (finalRoles.length > 0 ? finalRoles[0] : 'Custom');

    const resolvedStatus: 'active' | 'inactive' =
      targetUser.status === 'inactive' || targetUser.isActive === false ? 'inactive' : 'active';

    const prevCanAddExpenses = Boolean(targetUser.permissions?.canAddExpenses);
    const nextCanAddExpenses = Boolean(next.permissions?.canAddExpenses);
    const baseFp: WorkerFinancialPermissions = isOwner
      ? { ...ADMIN_FINANCIAL_PERMISSIONS }
      : next.financialPermissions
      ? { ...next.financialPermissions }
      : getWorkerFinancialPermissions(targetUser);
    const finalFp: WorkerFinancialPermissions =
      !isOwner && !next.financialPermissions && nextCanAddExpenses !== prevCanAddExpenses
        ? {
            ...baseFp,
            canAddDailyExpense: nextCanAddExpenses,
            canManageExpenses: Boolean(
              nextCanAddExpenses ||
                baseFp.canViewOwnExpenses ||
                baseFp.canViewAllExpenses ||
                baseFp.canEditOrDeleteExpenses
            ),
          }
        : baseFp;

    const syncedPerms: WorkerPermissions = isOwner
      ? { ...DEFAULT_ROLE_WORKER_PERMISSIONS.Admin }
      : syncLegacyPermissionsWithFinancial(
          { ...DEFAULT_EMPTY_PERMISSIONS, ...next.permissions },
          finalFp
        );

    const updatedUser: User = {
      ...targetUser,
      role: finalPrimary,
      roles: finalRoles,
      assignedRoles: finalRoles,
      status: resolvedStatus,
      isActive: resolvedStatus === 'active',
      permissions: syncedPerms,
      financialPermissions: finalFp,
      canViewPreviousSales: Boolean(finalFp.canViewPreviousSales),
      canViewAccountBalance: Boolean(finalFp.canViewAccountBalance),
      canViewTotalRevenue: Boolean(finalFp.canViewTotalRevenue),
      canViewAllReports: Boolean(finalFp.canViewAllReports),
      canViewDateRanges: Boolean(finalFp.canViewDateRanges),
      canExportReports: Boolean(finalFp.canExportReports),
      canViewCreditCustomers: Boolean(finalFp.canViewCreditCustomers),
      canViewSupplierBills: Boolean(finalFp.canViewSupplierBills),
      canDeleteSupplierBills: Boolean(finalFp.canDeleteSupplierBills),
      canViewSupplierBalances: Boolean(finalFp.canViewSupplierBalances),
      canCreatePurchaseOrders: Boolean(finalFp.canCreatePurchaseOrders),
      canRecordSupplierPayments: Boolean(finalFp.canRecordSupplierPayments),
      canBulkImportProducts: Boolean(finalFp.canBulkImportProducts),
      canQuickRestock: Boolean(finalFp.canQuickRestock),
      canApplyDiscounts: Boolean(finalFp.canApplyDiscounts),
      updatedAt: new Date().toISOString(),
    };

    setLocalStaffUsers((prev) => {
      const nextList = prev.map((u) => (u.id === updatedUser.id ? updatedUser : u));
      persistWorkerListLocally(nextList);
      return nextList;
    });

    setDirtyInlineWorkerIds((prev) => ({
      ...prev,
      [updatedUser.id]: true,
    }));
  };

  const duplicateWorkerMatch = useMemo(() => {
    if (!workerModalOpen) return null;
    if (!workerName.trim() && !workerPhone.trim()) return null;
    return findDuplicateWorker(
      { id: editingWorkerId || undefined, name: workerName, phone: workerPhone },
      localStaffUsers,
      editingWorkerId || undefined
    );
  }, [workerModalOpen, editingWorkerId, workerName, workerPhone, localStaffUsers]);

  const duplicatePinWorker = useMemo(() => {
    if (!workerModalOpen) return null;
    const cleanPin = workerPin.trim();
    if (cleanPin.length < 4) return null;
    return (
      localStaffUsers.find(
        (u) => u.id !== editingWorkerId && String(u.pin || '').trim() === cleanPin
      ) || null
    );
  }, [workerModalOpen, editingWorkerId, workerPin, localStaffUsers]);

  const duplicateEmailWorker = useMemo(() => {
    if (!workerModalOpen) return null;
    const cleanEmail = workerEmail.trim().toLowerCase();
    if (!cleanEmail) return null;
    return (
      localStaffUsers.find(
        (u) =>
          u.id !== editingWorkerId &&
          String(u.email || '').trim().toLowerCase() === cleanEmail
      ) || null
    );
  }, [workerModalOpen, editingWorkerId, workerEmail, localStaffUsers]);

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = workerName.trim();
    if (!trimmedName) {
      triggerNotify('Please enter the worker full name.');
      return;
    }

    if (duplicateWorkerMatch) {
      triggerNotify(
        `Blocked duplicate: "${duplicateWorkerMatch.existingRecord.name}" already exists (${duplicateWorkerMatch.matchReason}).`
      );
      return;
    }

    const trimmedPin = workerPin.trim();
    if (!/^\d{4,6}$/.test(trimmedPin)) {
      const errMsg = 'Please enter a valid 4 to 6 digit numeric PIN for this worker.';
      setWorkerPinError(errMsg);
      triggerNotify(errMsg);
      return;
    }

    if (duplicatePinWorker) {
      const errMsg = `PIN "${trimmedPin}" is already used by "${duplicatePinWorker.name}". Choose a unique PIN for this worker.`;
      setWorkerPinError(errMsg);
      triggerNotify(errMsg);
      return;
    }

    if (duplicateEmailWorker) {
      triggerNotify(
        `Email "${workerEmail.trim()}" is already assigned to "${duplicateEmailWorker.name}". Use a unique email for each worker.`
      );
      return;
    }

    setWorkerPinError(null);
    setIsSavingWorker(true);

    const trimmedPhone = workerPhone.trim();
    const trimmedEmail = workerEmail.trim();
    const trimmedUsername = workerUsername.trim().replace(/^@+/, '');
    const trimmedAccountType = workerAccountType.trim();
    const existing = editingWorkerId
      ? localStaffUsers.find((u) => u.id === editingWorkerId)
      : undefined;
    const isOwner = isProtectedOwnerAccount(existing);

    const cleanRoles = workerRoles.filter((r) => r !== 'Custom');
    const finalRoles =
      isOwner && !cleanRoles.includes('Admin')
        ? (['Admin', ...cleanRoles] as Role[])
        : cleanRoles;
    const chosenRole: Role = finalRoles.includes('Admin')
      ? 'Admin'
      : finalRoles.length > 0
      ? finalRoles[0]
      : workerRole || 'Custom';
    const combinedPerms = getCombinedPermissionsForRoles(finalRoles);
    const finalFinancialPerms: WorkerFinancialPermissions = isOwner
      ? { ...ADMIN_FINANCIAL_PERMISSIONS }
      : { ...DEFAULT_FINANCIAL_PERMISSIONS, ...workerFinancialPermsObj };
    const finalPermissions: WorkerPermissions = isOwner
      ? { ...DEFAULT_ROLE_WORKER_PERMISSIONS.Admin }
      : syncLegacyPermissionsWithFinancial(
          { ...DEFAULT_EMPTY_PERMISSIONS, ...combinedPerms, ...workerPermsObj },
          finalFinancialPerms
        );

    try {
      if (editingWorkerId) {
        const updatedUser: User = {
          ...(existing || {}),
          id: editingWorkerId,
          name: trimmedName,
          username: trimmedUsername || undefined,
          accountType: trimmedAccountType || chosenRole,
          phone: trimmedPhone || undefined,
          email: trimmedEmail,
          role: chosenRole,
          roles: finalRoles,
          assignedRoles: finalRoles as string[],
          commissionRate: Number(workerCommission) || 0,
          pin: trimmedPin,
          permissions: finalPermissions,
          financialPermissions: finalFinancialPerms,
          canViewPreviousSales: Boolean(finalFinancialPerms.canViewPreviousSales),
          canViewAccountBalance: Boolean(finalFinancialPerms.canViewAccountBalance),
          canViewTotalRevenue: Boolean(finalFinancialPerms.canViewTotalRevenue),
          canViewAllReports: Boolean(finalFinancialPerms.canViewAllReports),
          canViewDateRanges: Boolean(finalFinancialPerms.canViewDateRanges),
          canExportReports: Boolean(finalFinancialPerms.canExportReports),
          canViewCreditCustomers: Boolean(finalFinancialPerms.canViewCreditCustomers),
          canViewSupplierBills: Boolean(finalFinancialPerms.canViewSupplierBills),
          canDeleteSupplierBills: Boolean(finalFinancialPerms.canDeleteSupplierBills),
          canViewSupplierBalances: Boolean(finalFinancialPerms.canViewSupplierBalances),
          canCreatePurchaseOrders: Boolean(finalFinancialPerms.canCreatePurchaseOrders),
          canRecordSupplierPayments: Boolean(finalFinancialPerms.canRecordSupplierPayments),
          canBulkImportProducts: Boolean(finalFinancialPerms.canBulkImportProducts),
          canQuickRestock: Boolean(finalFinancialPerms.canQuickRestock),
          canApplyDiscounts: Boolean(finalFinancialPerms.canApplyDiscounts),
          status: workerStatus,
          isActive: workerStatus === 'active',
          hireDate: existing?.hireDate || new Date().toISOString().slice(0, 10),
          updatedAt: new Date().toISOString(),
        };

        let nextSnapshot: User[] = [];
        setLocalStaffUsers((prev) => {
          const next = prev.map((u) => (u.id === updatedUser.id ? updatedUser : u));
          persistWorkerListLocally(next);
          nextSnapshot = next;
          return next;
        });

        setDirtyInlineWorkerIds((prev) => {
          if (!prev[updatedUser.id]) return prev;
          const copy = { ...prev };
          delete copy[updatedUser.id];
          return copy;
        });

        if (onUpdateUser) {
          onUpdateUser(updatedUser);
        }

        triggerNotify(`Worker saved locally — "${trimmedName}" updated! Tap Sync to upload.`);
      } else {
        const newId = `staff-${Date.now()}`;
        const newUser: User = {
          id: newId,
          name: trimmedName,
          username: trimmedUsername || undefined,
          accountType: trimmedAccountType || chosenRole,
          phone: trimmedPhone || undefined,
          email: trimmedEmail,
          role: chosenRole,
          roles: finalRoles,
          assignedRoles: finalRoles as string[],
          commissionRate: Number(workerCommission) || 0,
          pin: trimmedPin,
          status: workerStatus,
          isActive: workerStatus === 'active',
          permissions: finalPermissions,
          financialPermissions: finalFinancialPerms,
          canViewPreviousSales: Boolean(finalFinancialPerms.canViewPreviousSales),
          canViewAccountBalance: Boolean(finalFinancialPerms.canViewAccountBalance),
          canViewTotalRevenue: Boolean(finalFinancialPerms.canViewTotalRevenue),
          canViewAllReports: Boolean(finalFinancialPerms.canViewAllReports),
          canViewDateRanges: Boolean(finalFinancialPerms.canViewDateRanges),
          canExportReports: Boolean(finalFinancialPerms.canExportReports),
          canViewCreditCustomers: Boolean(finalFinancialPerms.canViewCreditCustomers),
          canViewSupplierBills: Boolean(finalFinancialPerms.canViewSupplierBills),
          canDeleteSupplierBills: Boolean(finalFinancialPerms.canDeleteSupplierBills),
          canViewSupplierBalances: Boolean(finalFinancialPerms.canViewSupplierBalances),
          canCreatePurchaseOrders: Boolean(finalFinancialPerms.canCreatePurchaseOrders),
          canRecordSupplierPayments: Boolean(finalFinancialPerms.canRecordSupplierPayments),
          canBulkImportProducts: Boolean(finalFinancialPerms.canBulkImportProducts),
          canQuickRestock: Boolean(finalFinancialPerms.canQuickRestock),
          canApplyDiscounts: Boolean(finalFinancialPerms.canApplyDiscounts),
          hireDate: new Date().toISOString().slice(0, 10),
          updatedAt: new Date().toISOString(),
        };

        let nextSnapshot: User[] = [];
        setLocalStaffUsers((prev) => {
          const next = [...prev, newUser];
          persistWorkerListLocally(next);
          nextSnapshot = next;
          return next;
        });

        if (onAddUser) {
          onAddUser(newUser);
        }

        triggerNotify(`Worker saved locally — "${trimmedName}" added! Tap Sync to upload.`);
      }

      setWorkerModalOpen(false);
    } finally {
      setIsSavingWorker(false);
    }
  };

  const handleDeleteWorker = (id: string, name: string) => {
    setWorkerPendingDelete({ id, name });
  };

  const confirmDeleteWorker = async () => {
    if (!workerPendingDelete) return;
    const { id, name } = workerPendingDelete;
    setWorkerPendingDelete(null);

    let nextSnapshot: User[] = [];
    setLocalStaffUsers((prev) => {
      const next = prev.filter((u) => u.id !== id);
      persistWorkerListLocally(next);
      nextSnapshot = next;
      return next;
    });

    setDirtyInlineWorkerIds((prev) => {
      if (!prev[id]) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    if (onDeleteUser) {
      onDeleteUser(id);
    }

    triggerNotify(`Worker "${name}" removed locally — tap Sync to update cloud.`);
  };

  // Persistent settings states (strictly scoped per stores/{storeId}, hydrated from unified storeSettings without mount-time clobbering)
  const hydratedScopeRef = useRef<string | null>(null);

  const shopNameKey = scopedKey('rofani_settings_shop_name');
  const [shopName, setShopName] = useState(() => {
    const saved =
      initialUnified.storeName ||
      safeGetJSON<string>(shopNameKey, activeStoreName || 'Rofani POS');
    if (isLegacyRofaniStoreBrand(saved)) {
      return 'Rofani POS';
    }
    return saved;
  });

  const branchKey = scopedKey('rofani_settings_branch');
  const [branchLocation, setBranchLocation] = useState(() =>
    initialUnified.branchLocation ||
    safeGetJSON<string>(branchKey, storeProfile?.branchAddress || '')
  );

  const footerKey = scopedKey('rofani_settings_footer');
  const [receiptFooter, setReceiptFooter] = useState(() =>
    safeGetJSON<string>(footerKey, 'Goods once sold are non-returnable after 7 days. Thank you for shopping with Rofani POS!')
  );

  const phoneKey = scopedKey('rofani_settings_phone');
  const [storePhone, setStorePhone] = useState(() =>
    initialUnified.phone ||
    safeGetJSON<string>(phoneKey, storeProfile?.phone || ownerPhone || '')
  );

  // Transaction settings
  const defaultPaymentKey = scopedKey('rofani_settings_default_payment');
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState(() =>
    safeGetJSON<string>(defaultPaymentKey, 'mpesa')
  );

  const autoPrintKey = scopedKey('rofani_settings_auto_print');
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(() =>
    safeGetJSON<boolean>(autoPrintKey, true)
  );

  const defaultRepKey = scopedKey('rofani_settings_default_rep');
  const [defaultSalesRep, setDefaultSalesRep] = useState(() =>
    safeGetJSON<string>(defaultRepKey, 'Any Available Cashier')
  );

  // Invoice Print settings
  const paperSizeKey = scopedKey('rofani_settings_paper_size');
  const [paperSize, setPaperSize] = useState(() =>
    safeGetJSON<string>(paperSizeKey, '58mm')
  );

  const showLogoKey = scopedKey('rofani_settings_show_logo');
  const [showLogoOnReceipt, setShowLogoOnReceipt] = useState(() =>
    safeGetJSON<boolean>(showLogoKey, true)
  );

  const customHeaderKey = scopedKey('rofani_settings_custom_header');
  const [customHeader, setCustomHeader] = useState(() =>
    safeGetJSON<string>(customHeaderKey, 'ROFANI POS OFFICIAL RECEIPT')
  );

  // Taxes settings
  const totRateKey = scopedKey('rofani_settings_tot_rate');
  const [kraTotRate, setKraTotRate] = useState(() =>
    safeGetJSON<number>(totRateKey, 1.5)
  );

  const enableVatKey = scopedKey('rofani_settings_enable_vat');
  const [enableVat, setEnableVat] = useState(() =>
    safeGetJSON<boolean>(enableVatKey, false)
  );

  const pricingModeKey = scopedKey('rofani_settings_pricing_mode');
  const [pricingMode, setPricingMode] = useState(() =>
    safeGetJSON<string>(pricingModeKey, 'tax_inclusive')
  );

  // Reminders & Notifications
  const lowStockKey = scopedKey('rofani_settings_low_stock_threshold');
  const [lowStockThreshold, setLowStockThreshold] = useState(() =>
    typeof initialUnified.notificationPreferences?.lowStockThreshold === 'number'
      ? initialUnified.notificationPreferences.lowStockThreshold
      : safeGetJSON<number>(lowStockKey, storeProfile?.notificationPreferences?.lowStockThreshold ?? 5)
  );

  const restockAlertsKey = scopedKey('rofani_settings_restock_alerts');
  const [enableRestockAlerts, setEnableRestockAlerts] = useState(() =>
    typeof initialUnified.notificationPreferences?.enableRestockAlerts === 'boolean'
      ? initialUnified.notificationPreferences.enableRestockAlerts
      : safeGetJSON<boolean>(restockAlertsKey, storeProfile?.notificationPreferences?.enableRestockAlerts ?? true)
  );

  // Party / Customer Management
  const custTypeKey = scopedKey('rofani_settings_default_cust_type');
  const [defaultCustomerType, setDefaultCustomerType] = useState(() =>
    safeGetJSON<string>(custTypeKey, 'Walk-in')
  );

  const creditLimitKey = scopedKey('rofani_settings_default_credit_limit');
  const [defaultCreditLimit, setDefaultCreditLimit] = useState(() =>
    safeGetJSON<number>(creditLimitKey, 10000)
  );

  // Item / Inventory Defaults
  const defaultUnitKey = scopedKey('rofani_settings_default_unit');
  const [defaultUnitCategory, setDefaultUnitCategory] = useState(() =>
    safeGetJSON<string>(defaultUnitKey, 'pcs')
  );

  // Safe local persistence for sub-panel options ONLY after hydration for the current scope completes
  useEffect(() => {
    if (hydratedScopeRef.current !== resolvedSettingsStoreId) {
      hydratedScopeRef.current = resolvedSettingsStoreId;
      return;
    }
    safeSetJSON(footerKey, receiptFooter);
    safeSetJSON(defaultPaymentKey, defaultPaymentMethod);
    safeSetJSON(autoPrintKey, autoPrintReceipt);
    safeSetJSON(defaultRepKey, defaultSalesRep);
    safeSetJSON(paperSizeKey, paperSize);
    safeSetJSON(showLogoKey, showLogoOnReceipt);
    safeSetJSON(customHeaderKey, customHeader);
    safeSetJSON(totRateKey, kraTotRate);
    safeSetJSON(enableVatKey, enableVat);
    safeSetJSON(pricingModeKey, pricingMode);
    safeSetJSON(custTypeKey, defaultCustomerType);
    safeSetJSON(creditLimitKey, defaultCreditLimit);
    safeSetJSON(defaultUnitKey, defaultUnitCategory);
  }, [
    resolvedSettingsStoreId,
    footerKey,
    receiptFooter,
    defaultPaymentKey,
    defaultPaymentMethod,
    autoPrintKey,
    autoPrintReceipt,
    defaultRepKey,
    defaultSalesRep,
    paperSizeKey,
    paperSize,
    showLogoKey,
    showLogoOnReceipt,
    customHeaderKey,
    customHeader,
    totRateKey,
    kraTotRate,
    enableVatKey,
    enableVat,
    pricingModeKey,
    pricingMode,
    custTypeKey,
    defaultCustomerType,
    creditLimitKey,
    defaultCreditLimit,
    defaultUnitKey,
    defaultUnitCategory,
  ]);

  // Keep scoped settings hydrated when store switches or cloud storeProfile loads (never clobbering non-empty values)
  useEffect(() => {
    const unified = loadUnifiedStoreSettings(resolvedSettingsStoreId, storeProfile, activeStoreLocationObj);
    const nextName =
      unified.storeName ||
      (activeStoreName && !isPlaceholderStoreName(activeStoreName) ? activeStoreName : '') ||
      safeGetJSON<string>(shopNameKey, activeStoreName || 'Rofani POS');
    if (nextName) {
      setShopName((prev) =>
        isPlaceholderStoreName(nextName) && prev && !isPlaceholderStoreName(prev) ? prev : nextName
      );
    }
    const nextPhone = unified.phone || storeProfile?.phone || ownerPhone || '';
    if (nextPhone) {
      setStorePhone(nextPhone);
    }
    if (unified.branchLocation) {
      setBranchLocation(unified.branchLocation);
    }
    if (typeof unified.notificationPreferences?.lowStockThreshold === 'number') {
      setLowStockThreshold(unified.notificationPreferences.lowStockThreshold);
    }
    if (typeof unified.notificationPreferences?.enableRestockAlerts === 'boolean') {
      setEnableRestockAlerts(unified.notificationPreferences.enableRestockAlerts);
    }
  }, [
    resolvedSettingsStoreId,
    storeProfile,
    activeStoreName,
    ownerPhone,
    shopNameKey,
    activeStoreLocationObj,
  ]);

  const { currency, currencyConfig, setCurrency, formatMoney } = useCurrency();
  const { symbol } = currencyConfig;

  const { lang, langConfig, dir, t, setLanguage } = useI18n();

  const handleUploadIdentityLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIdentityLogoError(null);
    try {
      const optimized = await optimizeImageFile(file, 320, 0.78);
      const nextFeatures = normalizeShopFeatures({
        ...resolvedFeatures,
        receiptShopLogoUrl: optimized,
      });
      const localSave = saveUnifiedStoreSettingsLocal(resolvedSettingsStoreId, {
        receiptLogoUrl: optimized,
        features: nextFeatures,
      });
      if (!localSave.saved || localSave.quotaExceeded) {
        setStorageSaveWarning(
          'Browser storage is full or near capacity — receipt logo saved to Cloud Sync, but local browser cache could not fit the full image.'
        );
      }
      if (onUpdateShopFeatures) {
        await onUpdateShopFeatures(nextFeatures);
      } else {
        syncShopFeaturesToModuleSettings(nextFeatures, resolvedSettingsStoreId);
      }
      triggerNotify('Receipt logo uploaded and saved for this store!');
    } catch {
      setIdentityLogoError('Could not process that logo image. Please try a PNG or JPG.');
    }
  };

  const handleRemoveIdentityLogo = async () => {
    const nextFeatures = normalizeShopFeatures({
      ...resolvedFeatures,
      receiptShopLogoUrl: '',
    });
    saveUnifiedStoreSettingsLocal(
      resolvedSettingsStoreId,
      { receiptLogoUrl: '', features: nextFeatures },
      { allowClearKeys: ['receiptLogoUrl'] }
    );
    if (onUpdateShopFeatures) {
      await onUpdateShopFeatures(nextFeatures);
    } else {
      syncShopFeaturesToModuleSettings(nextFeatures, resolvedSettingsStoreId);
    }
    triggerNotify('Receipt logo removed.');
  };

  const handleSaveIdentityAndBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditStoreSettings) return;
    setIdentitySaving(true);
    setStorageSaveWarning(null);
    try {
      const trimmedName = identityShopName.trim();
      const cleanName =
        !trimmedName || isLegacyRofaniStoreBrand(trimmedName) ? 'Rofani POS' : trimmedName;
      const cleanPhone = identityPhone.trim();
      const cleanPaybill = identityPaybill.trim();
      const cleanPin = identityKraPin.trim().toUpperCase();
      const nowIso = new Date().toISOString();

      setIdentityShopName(cleanName);
      setShopName(cleanName);
      setStorePhone(cleanPhone);
      setIdentityKraPin(cleanPin);
      setIdentityDirty(false);

      const localSave = saveUnifiedStoreSettingsLocal(
        resolvedSettingsStoreId,
        {
          storeName: cleanName,
          phone: cleanPhone,
          paybillTillNumber: cleanPaybill,
          tillNumber: cleanPaybill,
          mpesaTill: cleanPaybill,
          kraPin: cleanPin,
          updatedAt: nowIso,
        },
        { allowClearKeys: ['phone', 'paybillTillNumber', 'tillNumber', 'mpesaTill', 'kraPin'] }
      );
      if (!localSave.saved || localSave.quotaExceeded) {
        setStorageSaveWarning(
          'Browser storage quota reached — some local preferences could not be written to localStorage. Clean temporary caches below to ensure offline saves succeed.'
        );
      }
      setStorageNonce((n) => n + 1);

      let identitySyncResult: { syncedToCloud: boolean; queuedOffline: boolean } | void;
      if (onSaveStoreIdentity) {
        identitySyncResult = await onSaveStoreIdentity({
          storeName: cleanName,
          phone: cleanPhone,
          paybillTillNumber: cleanPaybill,
          kraPin: cleanPin,
        });
      } else {
        await Promise.resolve(onUpdateStoreName?.(cleanName));
        await Promise.resolve(onUpdateStorePhone?.(cleanPhone));
        await Promise.resolve(onUpdatePaybillTillNumber?.(cleanPaybill));
        if (onUpdateStoreKraPin) {
          await onUpdateStoreKraPin(cleanPin);
        }
      }

      if (onUpdateCompanySettings) {
        const locPin = storeProfile?.locationPin;
        const notif = storeProfile?.notificationPreferences;
        const online = storeProfile?.onlineStoreSettings;
        const mergedSaved = localSave.settings;
        const resolvedAddr =
          mergedSaved.address ||
          mergedSaved.location ||
          locPin?.address ||
          storeProfile?.branchAddress ||
          '';
        await onUpdateCompanySettings({
          storeName: cleanName,
          phone: cleanPhone || '',
          locationPin: {
            address: resolvedAddr,
            city: mergedSaved.city || locPin?.city || storeProfile?.branchCity || '',
            country: mergedSaved.country || locPin?.country || 'Kenya',
            landmarkNote: mergedSaved.landmarkNote ?? locPin?.landmarkNote,
            latitude:
              typeof mergedSaved.latitude === 'number'
                ? mergedSaved.latitude
                : typeof locPin?.latitude === 'number'
                ? locPin.latitude
                : null,
            longitude:
              typeof mergedSaved.longitude === 'number'
                ? mergedSaved.longitude
                : typeof locPin?.longitude === 'number'
                ? locPin.longitude
                : null,
            googleMapsUrl: mergedSaved.googleMapsUrl || locPin?.googleMapsUrl,
            updatedAt: nowIso,
          },
          isSupplier: Boolean(storeProfile?.isSupplier ?? mergedSaved.isSupplier),
          supplierOrderingEnabled: Boolean(
            storeProfile?.supplierOrderingEnabled ?? mergedSaved.supplierOrderingEnabled
          ),
          supplierMinOrderAmount: Number(
            storeProfile?.supplierMinOrderAmount ?? mergedSaved.supplierMinOrderAmount ?? 0
          ),
          supplierOrderNote:
            storeProfile?.supplierOrderNote ?? mergedSaved.supplierOrderNote ?? '',
          notificationPreferences: {
            lowStockThreshold:
              notif?.lowStockThreshold ??
              mergedSaved.notificationPreferences?.lowStockThreshold ??
              lowStockThreshold,
            enableRestockAlerts:
              notif?.enableRestockAlerts ??
              mergedSaved.notificationPreferences?.enableRestockAlerts ??
              enableRestockAlerts,
            alertOnSaleEditDelete:
              notif?.alertOnSaleEditDelete ??
              mergedSaved.notificationPreferences?.alertOnSaleEditDelete ??
              true,
            alertOnAnySale:
              notif?.alertOnAnySale ?? mergedSaved.notificationPreferences?.alertOnAnySale ?? false,
            enable9PmDailySummary:
              notif?.enable9PmDailySummary ??
              mergedSaved.notificationPreferences?.enable9PmDailySummary ??
              true,
            updatedAt: nowIso,
          },
          backupEmail:
            storeProfile?.backupEmail || mergedSaved.backupEmail || confirmedBackupEmail || undefined,
          emailAutoBackupEnabled:
            storeProfile?.emailAutoBackupEnabled ?? mergedSaved.emailAutoBackupEnabled,
          onlineStoreSettings: {
            enabled: online ? Boolean(online.enabled) : mergedSaved.onlineStoreSettings?.enabled ?? true,
            storefrontName:
              online?.storefrontName || mergedSaved.onlineStoreSettings?.storefrontName || cleanName,
            tagline:
              online?.tagline ||
              mergedSaved.onlineStoreSettings?.tagline ||
              'Order quality products online with instant M-Pesa delivery or store pickup.',
            whatsappPhone:
              online?.whatsappPhone ||
              mergedSaved.onlineStoreSettings?.whatsappPhone ||
              cleanPhone ||
              '',
            enableDelivery:
              online ? Boolean(online.enableDelivery) : mergedSaved.onlineStoreSettings?.enableDelivery ?? true,
            deliveryFee:
              typeof online?.deliveryFee === 'number'
                ? online.deliveryFee
                : mergedSaved.onlineStoreSettings?.deliveryFee ?? 300,
            freeDeliveryThreshold:
              typeof online?.freeDeliveryThreshold === 'number'
                ? online.freeDeliveryThreshold
                : mergedSaved.onlineStoreSettings?.freeDeliveryThreshold ?? 3000,
            enableStorePickup:
              online
                ? Boolean(online.enableStorePickup)
                : mergedSaved.onlineStoreSettings?.enableStorePickup ?? true,
            acceptMpesa:
              online ? Boolean(online.acceptMpesa) : mergedSaved.onlineStoreSettings?.acceptMpesa ?? true,
            acceptCard:
              online ? Boolean(online.acceptCard) : mergedSaved.onlineStoreSettings?.acceptCard ?? true,
            acceptCashOnDelivery:
              online
                ? Boolean(online.acceptCashOnDelivery)
                : mergedSaved.onlineStoreSettings?.acceptCashOnDelivery ?? true,
            updatedAt: nowIso,
          },
        });
      }

      const queuedOffline =
        (identitySyncResult && identitySyncResult.queuedOffline) ||
        (typeof navigator !== 'undefined' && !navigator.onLine);
      triggerNotify(
        queuedOffline
          ? 'Shop Identity & Branding saved locally — will sync to cloud automatically once online.'
          : 'Shop Identity & Branding saved and synced for this store!'
      );
    } finally {
      setIdentitySaving(false);
    }
  };

  const settingsMenuItems = [
    {
      id: 'general' as SettingCategoryKey,
      icon: Building2,
      color: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
      title: 'Formatting, Layout & Document Modules',
      description: 'Decimal places, date format, unsaved warning, multifirm transfers & quotation/delivery notes.',
      keywords: ['decimal', 'date format', 'multifirm', 'quotation', 'estimate', 'proforma', 'delivery note', 'stock transfer']
    },
    {
      id: 'transaction' as SettingCategoryKey,
      icon: CreditCard,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
      title: 'Transaction',
      description: 'Invoice numbers, prefixes, item table columns, barcode scanner, round-off, share format, profit & PIN rules.',
      keywords: ['payment', 'cash', 'mpesa', 'receipt', 'print', 'sales rep', 'transaction', 'prefix', 'invoice', 'barcode', 'profit', 'round off', 'passcode', 'terms', 'transport', 'charges']
    },
    {
      id: 'shop_controls' as SettingCategoryKey,
      icon: ShieldCheck,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
      title: 'Shop Controls, Protection & Summary',
      description: 'Cart cache, homepage live summary cards, below-cost sale guard, expiry alerts, inactivity lock & 9 PM summary.',
      keywords: ['cart', 'cache', 'homepage', 'summary', 'below cost', 'buying price', 'expiry', 'inactivity', 'lock', '9pm', 'daily summary', 'qr', 'alert', 'notification', 'protect']
    },
    {
      id: 'print_tax' as SettingCategoryKey,
      icon: Printer,
      color: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
      title: 'Invoice Print & Taxes',
      description: 'Paper size selection, receipt header/footer, optional Sales Tax / Levy, and business Tax PIN.',
      keywords: ['invoice', 'print', 'paper', '58mm', '80mm', 'a4', 'logo', 'thermal', 'tax', 'levy', 'tot', 'vat']
    },
    {
      id: 'users' as SettingCategoryKey,
      icon: Users,
      color: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
      title: 'User Management',
      description: 'Add/edit cashiers, set roles, assign granular categorized permissions & PINs.',
      keywords: ['user', 'cashier', 'admin', 'role', 'commission', 'staff', 'permissions']
    },
    {
      id: 'reminders' as SettingCategoryKey,
      icon: Bell,
      color: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
      title: 'Reminders & Notifications',
      description: 'Low stock alerts threshold, stock reorder notifications.',
      keywords: ['reminder', 'notification', 'low stock', 'alert', 'reorder']
    },
    {
      id: 'party' as SettingCategoryKey,
      icon: UserCheck,
      color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
      title: 'Party / Customer Management',
      description: 'Walk-in vs registered customer profiles, credit limit settings.',
      keywords: ['customer', 'party', 'walk-in', 'credit', 'limit']
    },
    {
      id: 'inventory' as SettingCategoryKey,
      icon: Package,
      color: 'text-teal-400 bg-teal-500/10 border-teal-500/30',
      title: 'Item / Inventory Defaults',
      description: 'Default unit categories, low stock trigger numbers.',
      keywords: ['item', 'inventory', 'unit', 'category', 'trigger', 'stock']
    },
    {
      id: 'expense_categories' as SettingCategoryKey,
      icon: Tag,
      color: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
      title: 'Expense Categories',
      description: 'Add, edit, or remove custom operating expense categories saved per store.',
      keywords: ['expense', 'expenses', 'category', 'categories', 'rent', 'utilities', 'salaries', 'wages', 'transport', 'restock', 'maintenance']
    }
  ];

  const filteredItems = settingsMenuItems.filter((item) => {
    if (!canEditStoreSettings) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.keywords.some((k) => k.includes(q))
    );
  });

  return (
    <div dir={dir} className="p-4 sm:p-6 pb-28 space-y-6 max-w-7xl mx-auto bg-slate-950 text-slate-100 min-h-screen">
      {/* Top Executive Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-600/20 text-blue-400 rounded-xl flex items-center justify-center border border-blue-500/30 shadow-inner">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-lg text-slate-100">{t('settings.title')}</h2>
              <span
                title={combinedBusinessExp.configs.map((c) => c.label).join(' + ')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[11px] font-bold"
              >
                <span>{combinedBusinessExp.summaryLabel}</span>
              </span>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-mono font-semibold text-slate-300"
                title={APP_BUILD_ID ? `Rofani POS ${APP_VERSION_TAG} (${APP_BUILD_ID})` : APP_VERSION_TAG}
              >
                {APP_VERSION_TAG}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {t('settings.subtitle')}
            </p>
          </div>
        </div>

        {/* Top Search, Store QR Code, Storage Analyzer */}
        <div className="w-full md:w-auto flex items-center gap-2 flex-wrap">
          {onOpenShopQrShare && (
            <button
              type="button"
              onClick={onOpenShopQrShare}
              className="px-3.5 py-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              <span>Store QR Code</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowStorageAnalyzerModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <HardDrive className="w-4 h-4" />
            <span>Storage Analyzer</span>
          </button>
          <div className="w-full sm:w-64 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings (e.g. Tax, Cart, Lock)..."
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
            />
          </div>
        </div>
      </div>

      {/* Expand All / Collapse All Accordion Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/80 border border-slate-800 rounded-2xl px-4 py-2.5">
        <span className="text-xs text-slate-400 font-medium">
          {Boolean(isSuperAdmin || isSuperAdminEmail(accountEmail)) ? (
            <>
              Store: <strong className="text-slate-200 font-mono">stores/{resolvedSettingsStoreId}</strong>
            </>
          ) : (
            <>
              Store: <strong className="text-slate-200">{activeStoreName}</strong>
            </>
          )}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSetAllSectionsExpanded(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            <span>Expand All</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetAllSectionsExpanded(false)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <ChevronsDownUp className="w-3.5 h-3.5" />
            <span>Collapse All</span>
          </button>
        </div>
      </div>

      {/* Storage Quota Warning Banner (prevents silent storage write failures) */}
      {(storageSaveWarning || storageStats.nearCapacity || storageStats.isCritical || storageStats.quotaWarningActive) && (
        <div
          role="alert"
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-lg ${
            storageSaveWarning || storageStats.isCritical || storageStats.quotaWarningActive
              ? 'bg-rose-950/70 border-rose-500/50 text-rose-100'
              : 'bg-amber-950/60 border-amber-500/45 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold text-white">
                {storageSaveWarning || storageStats.isCritical || storageStats.quotaWarningActive
                  ? `Browser Storage At/Near Quota (${storageStats.usedKb.toLocaleString()} / ${storageStats.maxKb.toLocaleString()} KB)`
                  : `Browser Storage Nearing Capacity (${storageStats.percentUsed.toFixed(1)}% Used)`}
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">
                {storageSaveWarning ||
                  'Freeing temporary browser caches ensures Store Settings and offline edits save reliably without hitting browser storage limits.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={async () => {
                const res = clearTransientLocalCaches();
                const offloadRes = await offloadHeavyLocalStorageToIDB({ forceAllCollections: true });
                const totalFreed = Math.round((res.freedKb + offloadRes.freedKb) * 10) / 10;
                setStorageSaveWarning(null);
                setStorageNonce((n) => n + 1);
                setStorageCleanupFeedback(
                  totalFreed > 0 || res.clearedCount > 0 || offloadRes.offloadedCount > 0
                    ? `Freed ${totalFreed} KB and moved ${offloadRes.offloadedCount} heavy dataset(s) safely into IndexedDB. Business records & settings stay intact.`
                    : 'Temporary caches trimmed & heavy datasets are safely in IndexedDB.'
                );
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer transition"
            >
              Optimize &amp; Clean Cache
            </button>
            <button
              type="button"
              onClick={() => setShowStorageAnalyzerModal(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs cursor-pointer transition"
            >
              Storage Analyzer
            </button>
          </div>
        </div>
      )}

      {storageCleanupFeedback && (
        <div className="bg-emerald-950/70 border border-emerald-500/45 text-emerald-200 text-xs p-3.5 rounded-xl flex items-center justify-between gap-2 font-medium shadow-lg">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{storageCleanupFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setStorageCleanupFeedback(null)}
            className="text-emerald-300 hover:text-white font-bold text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Floating High-Visibility Toast Notification (renders cleanly above all modals) */}
      {successToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[220] max-w-sm bg-emerald-950/95 border border-emerald-500/70 text-emerald-100 text-xs px-4 py-3 rounded-2xl flex items-center gap-2.5 font-bold shadow-2xl backdrop-blur-md"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1">{successToast}</span>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="p-1 rounded-lg hover:bg-emerald-900/80 text-emerald-300 hover:text-white transition cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Owner Role Protection Notice for Restricted Staff */}
      {!canEditStoreSettings && (
        <div className="bg-amber-950/50 border border-amber-500/40 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-100 shadow-lg">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h3 className="font-extrabold text-sm text-amber-200">Shop Owner Access Required</h3>
            <p className="text-slate-300 leading-relaxed">
              Store customization, GPS location pin, supplier mode, backup email destination, shop features, PIN security, and user permissions are locked to the Shop Owner. You can still adjust display language or lock the register below.
            </p>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: SHOP IDENTITY & BRANDING (Collapsible)                     */}
      {/* ===================================================================== */}
      <section className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          id="section-header-identity"
          onClick={() => setSectionIdentityOpen((v) => !v)}
          className="w-full px-5 py-4 bg-slate-900 hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left cursor-pointer transition border-b border-slate-800/80"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-400 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  1. Shop Identity &amp; Branding
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[11px] font-bold truncate max-w-[200px]">
                  {identityShopName || activeStoreName}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Shop Name, Phone/Till, Receipt Logo, KRA PIN, Address/GPS Pin, Storefront &amp; Account Security
              </p>
            </div>
          </div>
          {sectionIdentityOpen ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {sectionIdentityOpen && (
          <div className="p-4 sm:p-5 space-y-5">
            {/* 1A. Core Shop Profile, Tax PIN & Receipt Logo */}
            {canEditStoreSettings && (
              <form
                onSubmit={handleSaveIdentityAndBranding}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <ReceiptText className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <h4 className="font-bold text-sm text-white">
                        Shop Name, Contact, KRA PIN &amp; Receipt Logo
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Printed on thermal/PDF receipts and customer storefront headers
                      </p>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={identitySaving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 transition cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{identitySaving ? 'Saving...' : 'Save Identity & Branding'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Shop Name
                    </label>
                    <input
                      type="text"
                      value={identityShopName}
                      onChange={(e) => {
                        setIdentityDirty(true);
                        setIdentityShopName(e.target.value);
                      }}
                      placeholder="Rofani POS"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-semibold placeholder:text-slate-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Phone / M-Pesa Contact
                    </label>
                    <input
                      type="text"
                      value={identityPhone}
                      onChange={(e) => {
                        setIdentityDirty(true);
                        setIdentityPhone(e.target.value);
                      }}
                      placeholder="e.g. +254 712 345 678"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono placeholder:text-slate-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      M-Pesa Paybill / Till
                    </label>
                    <input
                      type="text"
                      value={identityPaybill}
                      onChange={(e) => {
                        setIdentityDirty(true);
                        setIdentityPaybill(e.target.value);
                      }}
                      placeholder="e.g. Till 1833804"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono placeholder:text-slate-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      KRA PIN (Optional Tax PIN)
                    </label>
                    <input
                      type="text"
                      value={identityKraPin}
                      onChange={(e) => {
                        setIdentityDirty(true);
                        setIdentityKraPin(e.target.value);
                      }}
                      placeholder="e.g. P051234567X"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold uppercase placeholder:text-slate-500/70 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>

                {/* Receipt Logo Uploader */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {resolvedFeatures.receiptShopLogoUrl ? (
                      <img
                        src={resolvedFeatures.receiptShopLogoUrl}
                        alt="Receipt Logo Preview"
                        className="w-11 h-11 rounded-lg object-contain bg-white p-1 shrink-0 border border-slate-700"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-200">Receipt Logo</div>
                      <p className="text-[11px] text-slate-400">
                        {resolvedFeatures.receiptShopLogoUrl
                          ? 'Active — printed at the top of customer receipts and invoices.'
                          : 'Optional PNG/JPG logo for thermal & PDF customer receipts.'}
                      </p>
                      {identityLogoError && (
                        <p className="text-[11px] text-rose-400 font-semibold mt-0.5">{identityLogoError}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={identityLogoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadIdentityLogo}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => identityLogoInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{resolvedFeatures.receiptShopLogoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                    </button>
                    {resolvedFeatures.receiptShopLogoUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveIdentityLogo}
                        className="px-2.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-700/60 text-rose-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                        title="Remove receipt logo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </form>
            )}

            {/* 1B. Address/Location Pin, Supplier Mode, Alerts & Online Storefront */}
            {canEditStoreSettings && onUpdateCompanySettings && (
              <CompanyOnlineStoreSettingsCard
                activeStoreId={resolvedSettingsStoreId}
                activeStoreName={activeStoreName}
                storeProfile={storeProfile}
                activeStoreLocation={stores.find((s) => s.id === activeStoreId) || stores[0]}
                confirmedBackupEmail={confirmedBackupEmail}
                accountEmail={accountEmail}
                ownerPhone={ownerPhone}
                isShopOwner={canEditStoreSettings}
                isSuperAdmin={Boolean(isSuperAdmin || isSuperAdminEmail(accountEmail))}
                externalSearchQuery={searchQuery}
                externalExpanded={sectionsExpanded}
                hideIdentityFields
                onSaveCompanySettings={async (payload) => {
                  await onUpdateCompanySettings(payload);
                  triggerNotify('Location, Supplier, Alerts & Online Store settings saved for this shop!');
                }}
                onOpenEmailBackupModal={onOpenEmailBackup}
              />
            )}

            {/* 1C. Business Type & Smart Starter Categories Card (Multi-Select + Custom Business Lines) */}
            {canEditStoreSettings && (() => {
              const persistBusinessLinesSelection = async (
                nextTypes: BusinessTypeId[],
                nextCustom: string[],
                statusMessage: string
              ) => {
                setSavingBusinessLines(true);
                try {
                  if (onUpdateBusinessTypes) {
                    await onUpdateBusinessTypes(nextTypes, nextCustom);
                  } else if (onUpdateBusinessType) {
                    await onUpdateBusinessType(nextTypes[0] || DEFAULT_BUSINESS_TYPE);
                  }
                  triggerNotify(statusMessage);
                } finally {
                  setSavingBusinessLines(false);
                }
              };

              const handleToggleBusinessType = async (btId: BusinessTypeId, label: string) => {
                const isCurrentlyChecked = selectedBusinessTypes.includes(btId);
                let nextTypes: BusinessTypeId[];
                if (isCurrentlyChecked) {
                  if (selectedBusinessTypes.length <= 1) {
                    triggerNotify('Keep at least one business type selected.');
                    return;
                  }
                  nextTypes = selectedBusinessTypes.filter((id) => id !== btId);
                } else {
                  nextTypes = [...selectedBusinessTypes, btId];
                }
                await persistBusinessLinesSelection(
                  nextTypes,
                  selectedCustomBusinessLines,
                  isCurrentlyChecked
                    ? `Removed ${label} from your active business lines.`
                    : `Added ${label}. Tap "Load Recommended Categories" anytime to add its starter categories.`
                );
              };

              const handleAddCustomLine = async () => {
                const clean = customBusinessLineDraft.trim().replace(/\s+/g, ' ').slice(0, 60);
                if (!clean) return;
                const alreadyExists = selectedCustomBusinessLines.some(
                  (line) => line.toLowerCase() === clean.toLowerCase()
                );
                if (alreadyExists) {
                  setCustomBusinessLineDraft('');
                  triggerNotify(`"${clean}" is already in your custom business lines.`);
                  return;
                }
                const nextCustom = [...selectedCustomBusinessLines, clean];
                setCustomBusinessLineDraft('');
                await persistBusinessLinesSelection(
                  selectedBusinessTypes,
                  nextCustom,
                  `Saved custom business line "${clean}" to your shop profile.`
                );
              };

              const handleRemoveCustomLine = async (lineToRemove: string) => {
                const nextCustom = selectedCustomBusinessLines.filter(
                  (line) => line.toLowerCase() !== lineToRemove.toLowerCase()
                );
                await persistBusinessLinesSelection(
                  selectedBusinessTypes,
                  nextCustom,
                  `Removed "${lineToRemove}" from custom business lines.`
                );
              };

              const totalSelectedCount =
                selectedBusinessTypes.length + selectedCustomBusinessLines.length;

              return (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-sm text-white">
                            Business Type &amp; Starter Setup
                          </h4>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold">
                            <span>{totalSelectedCount} Selected</span>
                            {savingBusinessLines && (
                              <span className="text-sky-300 ml-1">• Saving...</span>
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Select one or many business lines your shop sells. Combines item helper hints &amp; starter categories without modifying existing products, sales, or categories.
                        </p>
                      </div>
                    </div>

                    {onLoadRecommendedCategories && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onLoadRecommendedCategories(
                            selectedBusinessTypes,
                            selectedCustomBusinessLines
                          );
                          if (res && (res.addedCategoriesCount > 0 || res.addedSubcategoriesCount > 0)) {
                            triggerNotify(
                              `Added ${res.addedCategoriesCount} starter categories (${res.addedSubcategoriesCount} subcategories) across your selected business lines. Existing products & sales untouched.`
                            );
                          } else {
                            triggerNotify(
                              'All recommended categories for your selected business lines are already in your store!'
                            );
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-lg shadow-emerald-600/20"
                      >
                        <Layers className="w-4 h-4" />
                        <span>Load Recommended Categories</span>
                      </button>
                    )}
                  </div>

                  {/* Active Selected Summary Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {combinedBusinessExp.configs.map((cfg) => (
                      <span
                        key={cfg.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-sky-200 text-[11px] font-semibold"
                      >
                        <span>{cfg.emoji}</span>
                        <span>{cfg.label}</span>
                      </span>
                    ))}
                    {selectedCustomBusinessLines.map((line) => (
                      <span
                        key={line}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 text-[11px] font-semibold"
                      >
                        <span>🏷️ {line}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomLine(line)}
                          aria-label={`Remove ${line}`}
                          className="text-indigo-300 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Multi-Select Checkbox Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {BUSINESS_TYPES.map((bt) => {
                      const isSelected = selectedBusinessTypes.includes(bt.id);
                      return (
                        <label
                          key={bt.id}
                          className={`text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 select-none ${
                            isSelected
                              ? 'bg-sky-500/15 border-sky-400 text-white shadow-sm'
                              : 'bg-slate-800/70 border-slate-700/80 text-slate-300 hover:border-slate-500 hover:bg-slate-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleBusinessType(bt.id, bt.label)}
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

                  {/* + Custom Business Line Input */}
                  <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor="custom-business-line-input"
                          className="block text-[11px] font-bold text-slate-300 mb-1"
                        >
                          + Custom Business Line
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="custom-business-line-input"
                            type="text"
                            value={customBusinessLineDraft}
                            onChange={(e) => setCustomBusinessLineDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleAddCustomLine();
                              }
                            }}
                            placeholder="e.g. Cosmetics & Perfumes, Spare Parts, Baby Shop, Stationery..."
                            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 focus:border-sky-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddCustomLine()}
                            disabled={!customBusinessLineDraft.trim() || savingBusinessLines}
                            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Line</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Combined Item Helper Tips */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-[11px]">
                    <div className="space-y-1 text-slate-300">
                      <div className="font-bold text-sky-300">
                        Combined Item Helper Tips ({combinedBusinessExp.configs.length} preset
                        {combinedBusinessExp.configs.length === 1 ? '' : 's'}
                        {selectedCustomBusinessLines.length > 0
                          ? ` + ${selectedCustomBusinessLines.length} custom`
                          : ''}
                        ):
                      </div>
                      <ul className="space-y-0.5 list-disc list-inside text-slate-300">
                        {combinedBusinessExp.helperTips.map((tip, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {combinedBusinessExp.suggestExpiryTracking && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold shrink-0">
                        <Sparkles className="w-3.5 h-3.5" />
                        Expiry Tracking Recommended
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 1D. Account, Multi-Branch & Terminal Security Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Card 1: Multi-Branch */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                        <GitBranch className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-white truncate">
                          {isMultiBranch ? (businessGroupName || activeStoreName) : 'Run more than one shop?'}
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          {isMultiBranch
                            ? `${branchCount} ${branchCount === 1 ? 'branch' : 'branches'} • Isolated stock & combined profit`
                            : 'Multi-Branch Business Group'}
                        </p>
                      </div>
                    </div>
                    {isMultiBranch && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 shrink-0">
                        Active
                      </span>
                    )}
                  </div>

                  <ul className="space-y-1.5 text-[11px] text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>Switch branches inside the app with isolated stock</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>Combined branch sales, wages, profit &amp; variance alerts</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>KSh 250/mo extra branch licensing &amp; cross-branch staff access</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  id="btn-settings-multi-branch"
                  onClick={() => {
                    if (onOpenMultiBranch) {
                      onOpenMultiBranch();
                    } else if (onOpenStoreManager) {
                      onOpenStoreManager();
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-sky-600/20"
                >
                  {isMultiBranch ? (
                    <>
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Switch Branch &amp; Group Report</span>
                    </>
                  ) : (
                    <>
                      <GitBranch className="w-4 h-4" />
                      <span>Upgrade to Multi-Branch</span>
                    </>
                  )}
                </button>
              </div>

              {/* Card 2: Account Summary + Change Password / Admin PIN */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account</div>
                        <h4 className="font-bold text-sm text-white truncate">
                          {activeStoreName}
                        </h4>
                        {ownerDisplayName && (
                          <p className="text-[11px] text-slate-300 truncate">Owner: {ownerDisplayName}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate font-mono">{ownerPhone || storePhone || 'No phone saved'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-300">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{accountEmail || 'Local / Offline Mode'}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {canEditStoreSettings ? (
                    <button
                      type="button"
                      id="btn-toggle-change-password"
                      onClick={() => {
                        setIsPasswordFormOpen((prev) => !prev);
                        setPasswordError(null);
                      }}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-between transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-400" />
                        <span>Change Password / Admin PIN</span>
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isPasswordFormOpen ? 'rotate-180' : ''}`} />
                    </button>
                  ) : (
                    <div className="w-full py-2.5 px-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-400 text-[11px] flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Admin PIN &amp; Password locked to Shop Owner</span>
                    </div>
                  )}

                  {canEditStoreSettings && isPasswordFormOpen && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setPasswordError(null);
                        const adminUser =
                          localStaffUsers.find((u) => u.role === 'Admin' || (u.roles || []).includes('Admin')) ||
                          localStaffUsers[0];
                        const expectedMaster = (masterPin || '').trim();
                        const rawAdminPin = (adminUser?.pin || '').trim();
                        const expectedAdminPin =
                          rawAdminPin && (rawAdminPin !== '1234' || expectedMaster === '1234')
                            ? rawAdminPin
                            : '';
                        const trimmedCurrent = currentPinInput.trim();
                        const trimmedNew = newPinInput.trim();
                        const trimmedConfirm = confirmPinInput.trim();

                        if (!trimmedCurrent) {
                          setPasswordError('Enter your current Password or Admin PIN.');
                          return;
                        }
                        if (
                          (expectedMaster || expectedAdminPin) &&
                          (!expectedMaster || trimmedCurrent !== expectedMaster) &&
                          (!expectedAdminPin || trimmedCurrent !== expectedAdminPin)
                        ) {
                          setPasswordError('Current Password / Admin PIN does not match.');
                          return;
                        }
                        if (trimmedNew.length < 4) {
                          setPasswordError('New Password / PIN must be at least 4 characters.');
                          return;
                        }
                        if (trimmedNew !== trimmedConfirm) {
                          setPasswordError('New Password / PIN and confirmation do not match.');
                          return;
                        }

                        setIsUpdatingPassword(true);
                        try {
                          if (onChangePasswordOrPin) {
                            await onChangePasswordOrPin({ currentPin: trimmedCurrent, newPin: trimmedNew });
                          } else {
                            safeSetJSON('rofani_app_pin', trimmedNew);
                            safeSetJSON('retail_pos_master_pin', trimmedNew);
                            onUpdateMasterPin?.(trimmedNew);
                          }
                          setCurrentPinInput('');
                          setNewPinInput('');
                          setConfirmPinInput('');
                          setIsPasswordFormOpen(false);
                          triggerNotify('Password / Admin PIN updated successfully!');
                        } catch (err: any) {
                          setPasswordError(err?.message || 'Failed to update Password / Admin PIN.');
                        } finally {
                          setIsUpdatingPassword(false);
                        }
                      }}
                      className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2.5 text-xs"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Current Password/PIN
                        </label>
                        <div className="relative">
                          <input
                            type={showCurrentPin ? 'text' : 'password'}
                            value={currentPinInput}
                            onChange={(e) => setCurrentPinInput(e.target.value)}
                            placeholder="Current PIN or password"
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-9 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCurrentPin((v) => !v)}
                            aria-label={showCurrentPin ? 'Hide current password' : 'Show current password'}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          New Password/PIN (min 4 characters)
                        </label>
                        <div className="relative">
                          <input
                            type={showNewPin ? 'text' : 'password'}
                            value={newPinInput}
                            onChange={(e) => setNewPinInput(e.target.value)}
                            placeholder="Min 4 characters"
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-9 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPin((v) => !v)}
                            aria-label={showNewPin ? 'Hide new password' : 'Show new password'}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Confirm New Password/PIN
                        </label>
                        <div className="relative">
                          <input
                            type={showConfirmPin ? 'text' : 'password'}
                            value={confirmPinInput}
                            onChange={(e) => setConfirmPinInput(e.target.value)}
                            placeholder="Re-enter new password/PIN"
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-9 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPin((v) => !v)}
                            aria-label={showConfirmPin ? 'Hide confirm password' : 'Show confirm password'}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {passwordError && (
                        <div className="bg-rose-950/80 border border-rose-500/40 text-rose-200 text-[11px] px-2.5 py-2 rounded-lg flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span>{passwordError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isUpdatingPassword}
                        className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-bold text-xs transition cursor-pointer"
                      >
                        {isUpdatingPassword ? 'Updating...' : 'Update Password'}
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Card 3: Security (PIN + Biometric Unlock) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                      <Fingerprint className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Security</div>
                      <h4 className="font-bold text-sm text-white">PIN &amp; Biometric Unlock</h4>
                    </div>
                  </div>

                  {canEditStoreSettings ? (
                    <>
                      <div className="bg-slate-800/70 border border-slate-700/70 rounded-xl p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-100">
                            PIN + Biometric / Fingerprint Unlock
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Use device fingerprint/passkey with automatic 4-digit Admin PIN fallback
                          </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={Boolean(biometricUnlockEnabled)}
                            disabled={isUpdatingBiometric}
                            onChange={async (e) => {
                              const nextVal = e.target.checked;
                              setIsUpdatingBiometric(true);
                              try {
                                if (onToggleBiometricUnlock) {
                                  await onToggleBiometricUnlock(nextVal);
                                } else {
                                  onToggleRequirePinOnStartup?.(nextVal || requirePinOnStartup);
                                }
                                triggerNotify(
                                  nextVal
                                    ? 'PIN + Biometric Fingerprint Unlock enabled!'
                                    : 'Biometric Fingerprint Unlock disabled (Admin PIN remains active).'
                                );
                              } finally {
                                setIsUpdatingBiometric(false);
                              }
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                        </label>
                      </div>

                      <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">Require PIN on Startup</span>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={Boolean(requirePinOnStartup)}
                            onChange={(e) => onToggleRequirePinOnStartup?.(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-500"></div>
                        </label>
                      </div>
                    </>
                  ) : (
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-400 flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Startup PIN &amp; Biometric settings are managed by the Shop Owner.</span>
                    </div>
                  )}
                </div>

                {onLockNow && (
                  <button
                    type="button"
                    id="btn-settings-lock-terminal"
                    onClick={onLockNow}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Lock className="w-4 h-4 text-amber-400" />
                    <span>Lock Register Now</span>
                  </button>
                )}
              </div>
            </div>

            {isOwnerOrSuperAdmin &&
              (!searchQuery.trim() ||
                'master pin owner pin passcode password security admin'.includes(
                  searchQuery.trim().toLowerCase()
                )) && (
                <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                  {renderChangeMasterPinCard('settings')}
                </div>
              )}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: LANGUAGE & CURRENCY (Collapsible, Single Dropdown Selector Each) */}
      {/* ===================================================================== */}
      <section className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          id="section-header-locale"
          onClick={() => setSectionLocaleOpen((v) => !v)}
          className="w-full px-5 py-4 bg-slate-900 hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left cursor-pointer transition border-b border-slate-800/80"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-400 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  2. Language &amp; Currency
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-[11px] font-bold">
                  {langConfig.nativeName} • {currencyConfig.code} ({currencyConfig.symbol})
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Choose interface language and store-wide display currency
              </p>
            </div>
          </div>
          {sectionLocaleOpen ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {sectionLocaleOpen && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 2A. Language / Lugha — Single Dropdown Selector */}
            {(!searchQuery.trim() ||
              'language lugha kiswahili french arabic portuguese spanish german chinese hindi rtl english'.includes(
                searchQuery.trim().toLowerCase()
              )) && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="flex items-start gap-3 border-b border-slate-800 pb-3.5">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-white">{t('settings.languageLabel')}</h4>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-[11px] font-bold">
                        {langConfig.nativeName} ({langConfig.code.toUpperCase()})
                      </span>
                      {langConfig.dir === 'rtl' && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                          RTL
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{t('settings.languageHint')}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="select-store-language"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
                  >
                    Select Language
                  </label>
                  <div className="relative">
                    <select
                      id="select-store-language"
                      value={lang}
                      onChange={(e) => {
                        const nextCode = e.target.value as AppLanguageCode;
                        const opt = SUPPORTED_LANGUAGES.find((item) => item.code === nextCode);
                        if (!opt || opt.code === lang) return;
                        setLanguage(opt.code);
                        triggerNotify(`${opt.nativeName} (${opt.label}) — ${t('settings.savedNotice')}`);
                      }}
                      className="w-full appearance-none bg-slate-950 border border-slate-700 hover:border-indigo-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-white text-sm font-bold rounded-xl pl-4 pr-11 py-3 transition cursor-pointer"
                    >
                      {SUPPORTED_LANGUAGES.map((opt) => (
                        <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
                          {opt.nativeName} — {opt.label} ({opt.code.toUpperCase()})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 text-indigo-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>
            )}

            {/* 2B. Store Currency — Single Dropdown Selector */}
            {canEditStoreSettings && (!searchQuery.trim() ||
              'store currency kes ksh usd eur gbp ugx tzs rwf etb ngn zar aed cny inr money'.includes(
                searchQuery.trim().toLowerCase()
              )) && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="flex items-start gap-3 border-b border-slate-800 pb-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-white">Store Currency</h4>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-bold font-mono">
                        {currencyConfig.code} ({currencyConfig.symbol})
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Applies across POS prices, receipts, stock-ins, expenses, payroll &amp; reports (Example: {formatMoney(1500)}). Subscription billing remains in KES.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="select-store-currency"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
                  >
                    Select Currency
                  </label>
                  <div className="relative">
                    <select
                      id="select-store-currency"
                      value={currency}
                      onChange={(e) => {
                        const nextCode = e.target.value as StoreCurrencyCode;
                        const c = STORE_CURRENCIES.find((item) => item.code === nextCode);
                        if (!c || c.code === currency) return;
                        setCurrency(c.code);
                        triggerNotify(`Store currency updated to ${c.code} (${c.symbol})`);
                      }}
                      className="w-full appearance-none bg-slate-950 border border-slate-700 hover:border-amber-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-white text-sm font-bold rounded-xl pl-4 pr-11 py-3 transition cursor-pointer"
                    >
                      {STORE_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-slate-900 text-white">
                          {c.code} ({c.symbol}) — {c.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 text-amber-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: SHOP FEATURE SWITCHES (Collapsible)                        */}
      {/* ===================================================================== */}
      <section className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          id="section-header-features"
          onClick={() => setSectionFeaturesOpen((v) => !v)}
          className="w-full px-5 py-4 bg-slate-900 hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left cursor-pointer transition border-b border-slate-800/80"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  3. Shop Feature Switches
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold">
                  Tax {resolvedFeatures.enableTax ? `ON (${resolvedFeatures.taxRatePercent}%)` : 'OFF'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Tax, Wholesale Pricing, Expiries, Product Images, QR Scanner, Receipts, Appearance &amp; Advanced Modules
              </p>
            </div>
          </div>
          {sectionFeaturesOpen ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {sectionFeaturesOpen && (
          <div className="p-4 sm:p-5 space-y-5">
            {/* 3A. Owner-Only Self-Service Customize Shop Features & Modules Panel */}
            {canEditStoreSettings && (
              <ShopFeaturesPanel
                activeStoreId={resolvedSettingsStoreId}
                activeStoreName={activeStoreName}
                initialFeatures={storeFeatures}
                externalSearchQuery={searchQuery}
                externalExpanded={sectionsExpanded}
                onSaveFeatures={async (nextFeatures) => {
                  if (onUpdateShopFeatures) {
                    await onUpdateShopFeatures(nextFeatures);
                  } else {
                    syncShopFeaturesToModuleSettings(nextFeatures, resolvedSettingsStoreId);
                  }
                  triggerNotify('Shop features updated for this store!');
                }}
                onNotify={(msg) => triggerNotify(msg)}
              />
            )}

            {/* 3B. Display Theme / Layout + Camera Barcode Permissions (Dark Mode) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  <Palette className="w-4 h-4 text-purple-400" />
                  <h4 className="font-bold text-sm text-white">Display Appearance &amp; View Mode</h4>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-slate-400">Display Theme</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeDisplayTheme?.('light');
                        triggerNotify('Display theme changed to Light Mode');
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        displayTheme === 'light'
                          ? 'bg-sky-600/25 border-sky-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeDisplayTheme?.('dark');
                        triggerNotify('Display theme changed to Dark Slate');
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        displayTheme === 'dark'
                          ? 'bg-sky-600/25 border-sky-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 text-sky-400" />
                      <span>Dark Slate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeDisplayTheme?.('contrast');
                        triggerNotify('Display theme changed to High Contrast');
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        displayTheme === 'contrast'
                          ? 'bg-sky-600/25 border-sky-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5 text-amber-300" />
                      <span>Contrast</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-400">Text &amp; Button Size</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeFontScale?.('normal');
                          triggerNotify('UI font density set to Standard');
                        }}
                        className={`p-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                          fontScale === 'normal'
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Standard</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeFontScale?.('large');
                          triggerNotify('UI font density set to Touch Large');
                        }}
                        className={`p-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                          fontScale === 'large'
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Large (+15%)</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-400">Screen Layout</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        id="btn-settings-switch-to-computer"
                        onClick={() => {
                          onChangeDeviceFormat?.('computer');
                          triggerNotify('Switched to Desktop / PC View');
                        }}
                        className={`p-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                          deviceFormat === 'computer'
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Desktop</span>
                      </button>
                      <button
                        type="button"
                        id="btn-settings-switch-to-phone"
                        onClick={() => {
                          onChangeDeviceFormat?.('phone');
                          triggerNotify('Switched to Mobile Phone View');
                        }}
                        className={`p-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition ${
                          deviceFormat === 'phone'
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Mobile</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onToggleSidebar && (
                    <button
                      type="button"
                      onClick={onToggleSidebar}
                      className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      {isSidebarCollapsed ? <PanelLeft className="w-3.5 h-3.5 text-sky-400" /> : <PanelLeftClose className="w-3.5 h-3.5 text-slate-400" />}
                      <span>{isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen().catch(() => {});
                      } else if (document.exitFullscreen) {
                        document.exitFullscreen();
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>Toggle Fullscreen</span>
                  </button>
                </div>
              </div>

              {cameraPermissionsSlot}
            </div>

            {/* 3C. Advanced Module Settings List (Owner Only, Zero Duplicate Currency/Data Rows) */}
            {canEditStoreSettings && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-lg overflow-hidden divide-y divide-slate-800/80">
                <div className="px-5 py-3 bg-slate-950/60 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    Advanced Module Settings ({filteredItems.length})
                  </span>
                </div>
                {filteredItems.length === 0 ? (
                  <div className="p-10 text-center text-slate-400 text-xs">
                    No setting options matched &ldquo;{searchQuery}&rdquo;. Try a different keyword.
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const IconComponent = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.id === 'expense_categories' && onOpenExpenseCategoryManager) {
                            onOpenExpenseCategoryManager();
                          } else {
                            setActiveSubPanel(item.id);
                          }
                        }}
                        className="w-full text-left p-4 sm:p-5 flex items-center justify-between hover:bg-slate-800/60 transition group cursor-pointer"
                      >
                        <div className="flex items-center gap-4">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 transition group-hover:scale-105 ${item.color}`}>
                            <IconComponent className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-slate-100 group-hover:text-blue-400 transition">
                              {item.title}
                            </h4>
                            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                              {item.description}
                            </p>
                          </div>
                        </div>

                        <div className="w-8 h-8 rounded-lg bg-slate-800/80 text-slate-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: DATA, SYNC & BACKUPS (Collapsible)                         */}
      {/* ===================================================================== */}
      {dataSyncSection && (
        <section className="bg-slate-900/50 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <button
            type="button"
            id="section-header-data"
            onClick={() => setSectionDataOpen((v) => !v)}
            className="w-full px-5 py-4 bg-slate-900 hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left cursor-pointer transition border-b border-slate-800/80"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-400 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    4. Data, Sync &amp; Backups
                  </h3>
                  {dataSyncSectionBadge && (
                    <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[11px] font-mono font-bold">
                      {dataSyncSectionBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isSuperAdmin
                    ? 'Connected Firestore Database ID, Live Sync, Phone/Email Backups, Restore & Store Reset'
                    : 'Live Sync, Phone/Email Backups, Restore & Store Reset'}
                </p>
              </div>
            </div>
            {sectionDataOpen ? (
              <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
            )}
          </button>

          {sectionDataOpen && (
            <div className="p-4 sm:p-5">
              {dataSyncSection}
            </div>
          )}
        </section>
      )}

      {canEditStoreSettings && activeSubPanel === 'inventory' && (
        <div className="fixed inset-0 z-[110] bg-slate-950 overflow-y-auto pb-32">
          <ItemSettingsView
            onBack={() => setActiveSubPanel(null)}
            onOpenCategoryManager={onOpenCategoryManager}
            activeStoreId={resolvedSettingsStoreId}
            activeStoreName={activeStoreName}
            isShopOwner={canEditStoreSettings}
          />
        </div>
      )}

      {canEditStoreSettings && activeSubPanel === 'general' && (
        <div className="fixed inset-0 z-[110] bg-slate-950 overflow-y-auto pb-32">
          <GeneralSettingsView
            onBack={() => setActiveSubPanel(null)}
            onOpenStoreManager={onOpenStoreManager}
            onOpenCloudSync={onOpenCloudSync}
            onOpenDataManagement={() => {
              setActiveSubPanel(null);
              if (onOpenDataManagement) {
                setTimeout(() => onOpenDataManagement(), 50);
              }
            }}
            onTriggerSync={onTriggerSync}
            onExportFullBackup={onExportFullBackup}
            onOpenEmailBackup={onOpenEmailBackup}
            displayTheme={displayTheme}
            onChangeDisplayTheme={onChangeDisplayTheme}
            requirePinOnStartup={requirePinOnStartup}
            onToggleRequirePinOnStartup={onToggleRequirePinOnStartup}
            masterPin={masterPin}
            onUpdateMasterPin={onUpdateMasterPin}
            onOpenMultiBranch={onOpenMultiBranch}
            isMultiBranch={isMultiBranch}
            businessGroupName={businessGroupName}
            branchCount={branchCount}
            activeStoreId={resolvedSettingsStoreId}
            isShopOwner={canEditStoreSettings}
          />
        </div>
      )}

      {canEditStoreSettings && activeSubPanel === 'print_tax' && (
        <div className="fixed inset-0 z-[110] bg-slate-950 overflow-y-auto pb-32">
          <PrintAndTaxSettingsView
            onBack={() => setActiveSubPanel(null)}
            storeKraPin={storeKraPin}
            onSaveStoreKraPin={onUpdateStoreKraPin}
            activeStoreId={resolvedSettingsStoreId}
            isShopOwner={canEditStoreSettings}
          />
        </div>
      )}

      {canEditStoreSettings && activeSubPanel === 'transaction' && (
        <div className="fixed inset-0 z-[110] bg-slate-950 overflow-y-auto pb-32">
          <TransactionSettingsView
            onBack={() => setActiveSubPanel(null)}
            activeStoreId={resolvedSettingsStoreId}
            activeStoreName={activeStoreName}
            stores={stores}
            requirePinOnStartup={requirePinOnStartup}
            isShopOwner={canEditStoreSettings}
          />
        </div>
      )}

      {canEditStoreSettings && activeSubPanel === 'shop_controls' && (
        <div className="fixed inset-0 z-[110] bg-slate-950 overflow-y-auto pb-32">
          <ShopControlsSettingsView
            onBack={() => setActiveSubPanel(null)}
            activeStoreId={resolvedSettingsStoreId}
            activeStoreName={activeStoreName}
            isShopOwner={canEditStoreSettings}
            onOpenShopQrShare={() => {
              if (onOpenShopQrShare) onOpenShopQrShare();
            }}
            onPreview9PmSummary={() => {
              if (onPreview9PmSummary) onPreview9PmSummary();
            }}
          />
        </div>
      )}

      {/* Sub-Panel Modal Overlay */}
      {canEditStoreSettings && activeSubPanel && activeSubPanel !== 'inventory' && activeSubPanel !== 'general' && activeSubPanel !== 'print_tax' && activeSubPanel !== 'transaction' && activeSubPanel !== 'shop_controls' && (
        <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            {/* Modal Header */}
            <div className="sticky top-0 z-20 shrink-0 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/95 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100 capitalize">
                    {(activeSubPanel as string) === 'users' && '👥 User Management & Granular Permissions'}
                    {(activeSubPanel as string) === 'reminders' && '🔔 Reminders & Low Stock Alerts'}
                    {(activeSubPanel as string) === 'party' && '🤝 Party & Customer Management'}
                  </h3>
                  <p className="text-xs text-slate-400">Configure parameters and save changes instantly</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSubPanel(null)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body with Inputs */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0 text-xs text-slate-300">
              {activeSubPanel === 'users' && (
                <div className="space-y-4">
                  {renderChangeMasterPinCard('users')}

                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl">
                    <div>
                      <div className="font-bold text-slate-100 text-sm">Staff &amp; Cashier Directory ({localStaffUsers.length})</div>
                      <p className="text-[11px] text-slate-400">Manage worker profiles, emails, login PINs &amp; permissions.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenAddWorker}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-blue-600/30 transition cursor-pointer shrink-0"
                    >
                      <span>+ Add New Worker</span>
                    </button>
                  </div>

                  {Object.keys(dirtyInlineWorkerIds).length > 0 && (
                    <div className="bg-amber-950/75 border border-amber-500/50 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-200 font-semibold">
                        Unsaved permission changes on {Object.keys(dirtyInlineWorkerIds).length} worker(s). Tap Save Changes to sync to cloud.
                      </span>
                      <button
                        type="button"
                        disabled={isSavingDirectory}
                        onClick={async () => {
                          setIsSavingDirectory(true);
                          try {
                            const dirtyTargets = localStaffUsers.filter((usr) => dirtyInlineWorkerIds[usr.id]);
                            await commitWorkerUpdates(dirtyTargets);
                          } finally {
                            setIsSavingDirectory(false);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold flex items-center gap-1.5 shadow transition cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingDirectory ? 'Saving...' : 'Save Changes'}</span>
                      </button>
                    </div>
                  )}

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={workerSearchQuery}
                      onChange={(e) => setWorkerSearchQuery(e.target.value)}
                      placeholder="Search workers by name, @username, email, role, or phone..."
                      className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="space-y-3">
                    {(() => {
                      const q = workerSearchQuery.trim().toLowerCase();
                      const filteredWorkers = q
                        ? localStaffUsers.filter(
                            (u) =>
                              (u.name || '').toLowerCase().includes(q) ||
                              (u.username || '').toLowerCase().includes(q) ||
                              (u.accountType || '').toLowerCase().includes(q) ||
                              (u.role || '').toLowerCase().includes(q) ||
                              (u.email || '').toLowerCase().includes(q) ||
                              (u.phone || '').toLowerCase().includes(q)
                          )
                        : localStaffUsers;
                      if (filteredWorkers.length === 0) {
                        return (
                          <div className="p-8 text-center text-slate-400 text-xs">
                            {localStaffUsers.length === 0
                              ? 'No workers configured yet. Click "+ Add New Worker" to create one.'
                              : `No workers matched "${workerSearchQuery}".`}
                          </div>
                        );
                      }
                      return filteredWorkers.map((u) => {
                        const currentActiveUser = safeGetJSON<any>('pos_active_cashier', safeGetJSON<any>('pos_current_session', safeGetJSON<any>('retail_pos_active_user', null)));
                        const isOnlineActive = currentActiveUser && (currentActiveUser.id === u.id || currentActiveUser.name?.toLowerCase() === u.name?.toLowerCase());
                        const userRoles = getUserRoles(u);
                        const userPermissions = getWorkerPermissions(u);
                        const isInactive = u.status === 'inactive' || u.isActive === false;
                        const isDirty = Boolean(dirtyInlineWorkerIds[u.id]);

                        return (
                        <div
                          key={u.id}
                          className={`p-3.5 bg-slate-950 border rounded-2xl space-y-3 transition ${
                            isDirty
                              ? 'border-amber-500/65 shadow-lg shadow-amber-950/30'
                              : 'border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-100 text-sm">{u.name}</span>
                                {u.username && (
                                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-sky-300">
                                    @{u.username}
                                  </span>
                                )}
                                {u.accountType && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/35 text-indigo-300">
                                    {u.accountType}
                                  </span>
                                )}
                                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                  u.role === 'Admin' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' :
                                  u.role === 'Manager' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                                  'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                }`}>
                                  {formatRoleDisplayLabel(u.role || 'Cashier')}
                                </span>

                                {isInactive ? (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-950/70 text-rose-300 border border-rose-700/50">
                                    Inactive
                                  </span>
                                ) : isOnlineActive ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-bold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    Online / Logged In ({currentActiveUser?.shiftStatus || 'Clocked In'})
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] bg-slate-800 text-slate-400 border border-slate-700 px-2.5 py-0.5 rounded-full font-medium">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono flex items-center gap-3 mt-1 flex-wrap">
                                <span>📞 {u.phone || 'No phone'}</span>
                                <span>💰 Comm: {u.commissionRate ?? 3}%</span>
                                <span className="text-amber-400 font-bold bg-amber-950/40 border border-amber-800/40 px-2 py-0.5 rounded-md">
                                  🔑 PIN: {u.pin || 'Not set'}
                                </span>
                                <span className="text-slate-400">
                                  ✉️ {u.email ? u.email : 'No email set'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              {isDirty && (
                                <button
                                  type="button"
                                  disabled={isSavingDirectory}
                                  onClick={async () => {
                                    setIsSavingDirectory(true);
                                    try {
                                      await commitWorkerUpdates([u]);
                                    } finally {
                                      setIsSavingDirectory(false);
                                    }
                                  }}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold rounded-xl text-xs flex items-center gap-1 shadow-md shadow-emerald-600/25 transition cursor-pointer"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>Save Changes</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEditWorker(u)}
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs flex items-center gap-1 transition cursor-pointer"
                              >
                                <span>✏️ Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWorker(u.id, u.name)}
                                className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-200 font-bold rounded-xl text-xs flex items-center gap-1 transition cursor-pointer border border-rose-800/60"
                              >
                                <span>🗑️ Remove</span>
                              </button>
                            </div>
                          </div>

                          {/* Redesigned Assigned Roles & Categorized Permissions */}
                          <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                            {canEditStoreSettings && !isProtectedOwnerAccount(u) && (
                              <FinancialPermissionsEditor
                                compact
                                value={getWorkerFinancialPermissions(u)}
                                onChange={(nextFp) => {
                                  const nextPerms = syncLegacyPermissionsWithFinancial(
                                    userPermissions,
                                    nextFp
                                  );
                                  handleInlineUserRolesChange(u, {
                                    roles: userRoles,
                                    permissions: nextPerms,
                                    financialPermissions: nextFp,
                                    primaryRole: u.role || 'Cashier',
                                  });
                                }}
                                onNotify={(msg) => triggerNotify(msg)}
                              />
                            )}

                            <AssignedRolesPermissionsSection
                              compact
                              roles={userRoles}
                              permissions={userPermissions}
                              primaryRole={u.role || 'Cashier'}
                              isOwnerProtected={isProtectedOwnerAccount(u)}
                              canAssignAdmin
                              onChange={(next) => handleInlineUserRolesChange(u, next)}
                              onNotify={(msg) => triggerNotify(msg)}
                            />
                          </div>
                        </div>
                      );
                    });
                    })()}
                  </div>
                </div>
              )}

              {activeSubPanel === 'reminders' && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">Low Stock Alert Threshold (Units)</label>
                    <input
                      type="number"
                      value={lowStockThreshold}
                      onChange={(e) => setLowStockThreshold(parseInt(e.target.value) || 5)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Items with stock count at or below this number trigger low stock alerts.</p>
                  </div>

                  <div className="flex items-center justify-between p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl">
                    <div>
                      <div className="font-bold text-slate-100">Stock Reorder Notifications</div>
                      <div className="text-[11px] text-slate-400">Show restocking prompt when items run low</div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableRestockAlerts}
                        onChange={(e) => setEnableRestockAlerts(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-600"></div>
                    </label>
                  </div>
                </div>
              )}

              {activeSubPanel === 'party' && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">Default Customer Profile Type</label>
                    <select
                      value={defaultCustomerType}
                      onChange={(e) => setDefaultCustomerType(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                    >
                      <option value="Walk-in">Walk-in Customer</option>
                      <option value="Registered">Registered Member</option>
                      <option value="Wholesale">Wholesale Partner</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-200 mb-1">Default Customer Credit Limit ({symbol})</label>
                    <input
                      type="number"
                      value={defaultCreditLimit}
                      onChange={(e) => setDefaultCreditLimit(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-indigo-400 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Modal Footer with Always-Visible Save Changes Button */}
            <div className="shrink-0 sticky bottom-0 z-20 p-4 sm:p-5 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveSubPanel(null)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Close
              </button>

              {activeSubPanel === 'users' ? (
                <button
                  type="button"
                  disabled={isSavingDirectory}
                  onClick={async () => {
                    setIsSavingDirectory(true);
                    try {
                      const dirtyIds = Object.keys(dirtyInlineWorkerIds);
                      const targets =
                        dirtyIds.length > 0
                          ? localStaffUsers.filter((u) => dirtyInlineWorkerIds[u.id])
                          : [];
                      await commitWorkerUpdates(targets);
                    } finally {
                      setIsSavingDirectory(false);
                    }
                  }}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 active:scale-95 text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-blue-600/30 transition cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {isSavingDirectory
                      ? 'Saving...'
                      : Object.keys(dirtyInlineWorkerIds).length > 0
                      ? `Save Changes (${Object.keys(dirtyInlineWorkerIds).length})`
                      : 'Save Changes'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    if (activeSubPanel === 'reminders') {
                      const saveRes = saveUnifiedStoreSettingsLocal(resolvedSettingsStoreId, {
                        notificationPreferences: {
                          ...(storeProfile?.notificationPreferences || {}),
                          lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
                          enableRestockAlerts: Boolean(enableRestockAlerts),
                          alertOnSaleEditDelete:
                            storeProfile?.notificationPreferences?.alertOnSaleEditDelete ?? true,
                          alertOnAnySale:
                            storeProfile?.notificationPreferences?.alertOnAnySale ?? false,
                          enable9PmDailySummary:
                            storeProfile?.notificationPreferences?.enable9PmDailySummary ?? true,
                          updatedAt: new Date().toISOString(),
                        },
                      });
                      if (!saveRes.saved || saveRes.quotaExceeded) {
                        setStorageSaveWarning(
                          'Browser storage quota reached while saving notification preferences.'
                        );
                      }
                      if (onUpdateCompanySettings) {
                        const locPin = storeProfile?.locationPin;
                        const unifiedLoc = saveRes.settings;
                        const online = storeProfile?.onlineStoreSettings;
                        await onUpdateCompanySettings({
                          locationPin: {
                            address: unifiedLoc.address || locPin?.address || storeProfile?.branchAddress || '',
                            city: unifiedLoc.city || locPin?.city || storeProfile?.branchCity || '',
                            country: unifiedLoc.country || locPin?.country || 'Kenya',
                            landmarkNote: unifiedLoc.landmarkNote ?? locPin?.landmarkNote,
                            latitude:
                              typeof unifiedLoc.latitude === 'number'
                                ? unifiedLoc.latitude
                                : typeof locPin?.latitude === 'number'
                                ? locPin.latitude
                                : null,
                            longitude:
                              typeof unifiedLoc.longitude === 'number'
                                ? unifiedLoc.longitude
                                : typeof locPin?.longitude === 'number'
                                ? locPin.longitude
                                : null,
                            googleMapsUrl: unifiedLoc.googleMapsUrl || locPin?.googleMapsUrl,
                            updatedAt: new Date().toISOString(),
                          },
                          isSupplier: Boolean(storeProfile?.isSupplier),
                          supplierOrderingEnabled: Boolean(storeProfile?.supplierOrderingEnabled),
                          supplierMinOrderAmount: Number(storeProfile?.supplierMinOrderAmount) || 0,
                          supplierOrderNote: storeProfile?.supplierOrderNote || '',
                          notificationPreferences: saveRes.settings.notificationPreferences!,
                          backupEmail: storeProfile?.backupEmail || confirmedBackupEmail || undefined,
                          emailAutoBackupEnabled: storeProfile?.emailAutoBackupEnabled,
                          onlineStoreSettings: {
                            enabled: online ? Boolean(online.enabled) : true,
                            storefrontName: online?.storefrontName || activeStoreName || 'Rofani POS',
                            tagline:
                              online?.tagline ||
                              'Order quality products online with instant M-Pesa delivery or store pickup.',
                            whatsappPhone: online?.whatsappPhone || identityPhone || '',
                            enableDelivery: online ? Boolean(online.enableDelivery) : true,
                            deliveryFee: typeof online?.deliveryFee === 'number' ? online.deliveryFee : 300,
                            freeDeliveryThreshold:
                              typeof online?.freeDeliveryThreshold === 'number'
                                ? online.freeDeliveryThreshold
                                : 3000,
                            enableStorePickup: online ? Boolean(online.enableStorePickup) : true,
                            acceptMpesa: online ? Boolean(online.acceptMpesa) : true,
                            acceptCard: online ? Boolean(online.acceptCard) : true,
                            acceptCashOnDelivery: online ? Boolean(online.acceptCashOnDelivery) : true,
                            updatedAt: new Date().toISOString(),
                          },
                        });
                      }
                    }
                    triggerNotify('Settings updated and saved successfully!');
                    setActiveSubPanel(null);
                  }}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-blue-600/30 transition cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Worker Modal with Categorized Granular Permission Chips */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-[115] bg-black/80 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col text-slate-100 h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] animate-scale-up">
            <div className="sticky top-0 z-20 p-4 sm:p-5 bg-slate-950/95 backdrop-blur-md text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-100">{editingWorkerId ? 'Edit Worker Profile & Permissions' : 'Add New Worker & Permissions'}</h3>
                  <p className="text-[11px] text-slate-400">Edit independent PIN, email, role permissions &amp; status</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1 min-h-0">
                {duplicateWorkerMatch && (
                  <div className="bg-amber-950/75 border border-amber-500/60 rounded-2xl p-3 space-y-2 text-xs">
                    <div className="flex items-start gap-2 text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-bold text-amber-200">
                          Existing worker found ({duplicateWorkerMatch.matchReason})
                        </p>
                        <p className="text-[11px] text-amber-100/90">
                          <span className="font-semibold text-white">{duplicateWorkerMatch.existingRecord.name}</span>
                          {' • '}Role: {duplicateWorkerMatch.existingRecord.role}
                          {duplicateWorkerMatch.existingRecord.phone ? ` • ${duplicateWorkerMatch.existingRecord.phone}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEditWorker(duplicateWorkerMatch.existingRecord)}
                      className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                    >
                      Open Existing Worker
                    </button>
                  </div>
                )}

                {(workerPinError || duplicatePinWorker || duplicateEmailWorker) && (
                  <div className="bg-rose-950/80 border border-rose-500/60 rounded-2xl p-3 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">
                        {workerPinError ||
                          (duplicatePinWorker
                            ? `PIN "${workerPin.trim()}" is already assigned to "${duplicatePinWorker.name}". Choose a unique PIN.`
                            : `Email "${workerEmail.trim()}" is already assigned to "${duplicateEmailWorker?.name}".`)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Worker Full Name *</label>
                    <input
                      type="text"
                      required
                      value={workerName}
                      onChange={(e) => setWorkerName(e.target.value)}
                      placeholder="E.g. Grace Makasi"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Username (Login Handle)</label>
                    <input
                      type="text"
                      value={workerUsername}
                      onChange={(e) => setWorkerUsername(e.target.value.replace(/\s+/g, '').toLowerCase())}
                      placeholder="E.g. grace.m"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Account Type</label>
                    <select
                      value={workerAccountType}
                      onChange={(e) => setWorkerAccountType(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    >
                      <option value="Cashier">Cashier</option>
                      <option value="Attendant">Attendant</option>
                      <option value="Sales Rep">Sales Rep</option>
                      <option value="Storekeeper">Storekeeper</option>
                      <option value="Manager">Manager</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={workerPhone}
                      onChange={(e) => setWorkerPhone(e.target.value)}
                      placeholder="E.g. +254 711 223344"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Worker Email Address (Independent Google / Login Email)
                    </label>
                    <input
                      type="email"
                      value={workerEmail}
                      onChange={(e) => setWorkerEmail(e.target.value)}
                      placeholder="E.g. grace@gmail.com (optional)"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Account Status</label>
                    <select
                      value={workerStatus}
                      onChange={(e) => setWorkerStatus(e.target.value as 'active' | 'inactive')}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    >
                      <option value="active">Active (Can Sign In)</option>
                      <option value="inactive">Inactive (Suspended / Disabled)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Role / Permission</label>
                    <select
                      value={workerRole}
                      onChange={(e) => {
                        const newRole = e.target.value as Role;
                        setWorkerRole(newRole);
                        if (newRole === 'Custom') {
                          setWorkerRoles([]);
                          setWorkerPermsObj({ ...DEFAULT_EMPTY_PERMISSIONS });
                        } else {
                          setWorkerRoles([newRole]);
                          setWorkerPermsObj({ ...DEFAULT_ROLE_WORKER_PERMISSIONS[newRole] });
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    >
                      <option value="Admin">Admin (Full Store Control)</option>
                      <option value="Manager">Manager</option>
                      <option value="Cashier">Cashier</option>
                      <option value="Storekeeper">Storekeeper</option>
                      <option value="Inventory Staff">Inventory Staff</option>
                      <option value="Sales Role">Sales Role</option>
                      <option value="Stock Ins Role">Stock Ins Role</option>
                      <option value="Stock Setup Role">Stock Setup Role</option>
                      <option value="Expenses Role">Expenses Role</option>
                      <option value="Custom">Custom Permissions</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Commission Rate (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      value={workerCommission}
                      onChange={(e) => setWorkerCommission(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-300">Access PIN (4-Digit) *</label>
                      <button
                        type="button"
                        onClick={generateRandomPin}
                        className="text-[10px] text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-2.5 h-2.5" /> Randomize
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={workerPin}
                      onChange={(e) => {
                        setWorkerPin(e.target.value.replace(/\D/g, ''));
                        if (workerPinError) setWorkerPinError(null);
                      }}
                      placeholder="4-6 digits"
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono font-bold tracking-widest text-center"
                    />
                  </div>
                </div>

                {/* Split Financial Permissions & One-Tap Presets (Owner Only) */}
                {canEditStoreSettings &&
                  !isProtectedOwnerAccount(
                    editingWorkerId ? localStaffUsers.find((u) => u.id === editingWorkerId) : null
                  ) && (
                    <div className="pt-2 border-t border-slate-800">
                      <FinancialPermissionsEditor
                        value={workerFinancialPermsObj}
                        onChange={(nextFp) => {
                          setWorkerFinancialPermsObj(nextFp);
                          setWorkerPermsObj((prev) => syncLegacyPermissionsWithFinancial(prev, nextFp));
                        }}
                        onNotify={(msg) => triggerNotify(msg)}
                      />
                    </div>
                  )}

                {/* Redesigned Assigned Roles & Categorized Permissions */}
                <div className="pt-2 border-t border-slate-800">
                  <AssignedRolesPermissionsSection
                    roles={workerRoles}
                    permissions={workerPermsObj}
                    primaryRole={workerRole}
                    isOwnerProtected={isProtectedOwnerAccount(
                      editingWorkerId ? localStaffUsers.find((u) => u.id === editingWorkerId) : null
                    )}
                    canAssignAdmin
                    onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
                      setWorkerRoles(nextRoles);
                      setWorkerRole(primaryRole);
                      setWorkerPermsObj(nextPerms);
                    }}
                    onNotify={(msg) => triggerNotify(msg)}
                  />
                </div>
              </div>

              {/* Sticky Footer Bar so Save Changes / Save Worker is ALWAYS visible on mobile & desktop */}
              <div className="shrink-0 sticky bottom-0 z-20 p-4 sm:p-5 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-400 hidden sm:inline truncate">
                  {editingWorkerId
                    ? `Editing ${workerName.trim() || 'worker'} — saves locally & to Cloud Firestore`
                    : 'New worker receives independent PIN, email & permissions'}
                </span>
                <div className="flex items-center justify-end gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setWorkerModalOpen(false)}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(duplicateWorkerMatch || duplicatePinWorker || duplicateEmailWorker || isSavingWorker)}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold rounded-xl shadow-lg shadow-blue-600/30 transition cursor-pointer flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {isSavingWorker
                        ? 'Saving...'
                        : editingWorkerId
                        ? 'Save Changes'
                        : 'Save Worker'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-app Worker Delete Confirmation Modal */}
      {workerPendingDelete && (
        <div className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">Remove Worker Profile?</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Are you sure you want to remove <strong className="text-slate-200">{workerPendingDelete.name}</strong> from this store&apos;s staff directory?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setWorkerPendingDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteWorker}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Remove Worker
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Storage Analyzer Modal */}
      {showStorageAnalyzerModal && (
        <div
          className="fixed inset-0 z-[115] bg-black/80 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
          onClick={() => setShowStorageAnalyzerModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Store Storage Analyzer"
        >
          <div
            className="w-full max-w-2xl h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto rounded-none sm:rounded-2xl pb-28 sm:pb-0"
            onClick={(e) => e.stopPropagation()}
          >
            <StorageAnalyzerTab
              activeStoreId={resolvedSettingsStoreId}
              storeName={activeStoreName}
              counts={{
                products: products.length,
                sales: transactions.length,
                customers: customers.length,
                suppliers: suppliers.length,
                expenses: expenses.length,
                staff: localStaffUsers.length,
                offers: offersCount,
                stockAudits: stockAuditsCount,
                badStock: badStockCount,
              }}
              onClose={() => setShowStorageAnalyzerModal(false)}
              isSuperAdmin={Boolean(isSuperAdmin || isSuperAdminEmail(accountEmail))}
            />
          </div>
        </div>
      )}
    </div>
  );
};
