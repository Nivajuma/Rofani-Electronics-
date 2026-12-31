import React, { useState, useEffect, useRef } from 'react';
import {
  Cloud,
  RefreshCw,
  Smartphone,
  Share2,
  Users,
  Copy,
  Check,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  UploadCloud,
  X,
  Radio,
  QrCode,
  Lock,
  Edit3,
  Eye,
  EyeOff,
  Shield,
  WifiOff,
  Download,
  RotateCcw,
  History,
  Clock,
  GitCompareArrows,
  HardDrive,
  Database,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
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
  getStoreCacheSummary,
  syncStoreIncrementalDeltaFromCloud,
  getRepairResyncCooldownInfo,
  RepairResyncProgress,
  RepairResyncResult,
} from '../../lib/cloudSync';
import {
  FIREBASE_UPGRADE_URL,
  OWNER_CLOUD_EMAIL,
  MANAGED_FIREBASE_PROJECT_ID,
  MANAGED_FIRESTORE_DATABASE_ID,
  firebaseConfig,
  isAuthorizedCloudUser,
  isQuotaExceededError,
  getIsQuotaExceeded,
  getQuotaLockInfo,
  verifyAndClearQuotaLock,
  markQuotaExceeded,
  clearQuotaExceeded,
  signInWithGoogleForCloud,
  signInWithGoogleRedirectForCloud,
  getFirebaseAuthConsoleUrl,
  signOutFromCloud,
} from '../../lib/firebase';
import { Product, User, Transaction, Customer, Supplier, Expense } from '../../types';
import {
  useNetworkStatus,
  MANUAL_RETRY_COOLDOWN_MS,
  SyncRetryResult,
  removePendingSyncItem,
} from '../../utils/offlineSync';
import { findRecoverableBackups } from '../../utils/backupRecovery';
import { useExportShareLock } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';
import {
  isShopOwnerRole,
  verifyStoreOwnerPin,
  isOwnerOnlyPendingSyncItem,
} from '../../utils/permissions';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  allUsers?: User[];
  transactions?: Transaction[];
  customers?: Customer[];
  suppliers?: Supplier[];
  expenses?: Expense[];
  cloudSyncStatus?: 'synced' | 'syncing' | 'offline' | 'error' | 'quota_exceeded';
  isQuotaExceeded?: boolean;
  lastSyncedTime?: string | null;
  onTriggerSync?: (options?: { manual?: boolean }) => Promise<SyncRetryResult | void> | void;
  onSyncCatalogComplete?: () => void;
  onSyncError?: () => void;
  onPullFromCloud?: () => Promise<{
    productsCount: number;
    salesCount: number;
    customersCount?: number;
    suppliersCount?: number;
    expensesCount?: number;
    usersCount?: number;
  } | void>;
  onFullResync?: () => Promise<{
    productsCount: number;
    salesCount: number;
    customersCount?: number;
    suppliersCount?: number;
    expensesCount?: number;
    usersCount?: number;
  } | void>;
  onRepairResync?: (onProgress?: (progress: RepairResyncProgress) => void) => Promise<RepairResyncResult>;
  onSyncDelta?: () => Promise<{ syncedDocsCount?: number; skipped?: boolean } | void>;
  onRetryCloudSyncCheck?: () => Promise<{
    ok: boolean;
    stillQuotaExceeded?: boolean;
    offline?: boolean;
    message: string;
  } | void>;
  onEmergencyRestore?: (sourceKey?: string) => Promise<boolean> | boolean;
  masterPin?: string;
  requirePinOnStartup?: boolean;
  onLockNow?: () => void;
  recoveryEmail?: string;
  emergencyKey?: string;
  conflictCount?: number;
  onOpenConflictAssistant?: () => void;
  firebaseUser?: { email?: string | null; emailVerified?: boolean; uid?: string } | null;
  activeStoreId?: string;
  activeStoreName?: string;
  isSuperAdmin?: boolean;
  isShopOwner?: boolean;
  currentUser?: User | null;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  products,
  allUsers = [],
  transactions = [],
  customers = [],
  suppliers = [],
  expenses = [],
  cloudSyncStatus = 'synced',
  isQuotaExceeded = false,
  lastSyncedTime = null,
  onTriggerSync,
  onSyncCatalogComplete,
  onSyncError,
  onPullFromCloud,
  onFullResync,
  onRepairResync,
  onSyncDelta,
  onRetryCloudSyncCheck,
  onEmergencyRestore,
  masterPin = '',
  requirePinOnStartup = true,
  onLockNow,
  recoveryEmail = 'NivaJuma@gmail.com',
  conflictCount = 0,
  onOpenConflictAssistant,
  firebaseUser = null,
  activeStoreId,
  activeStoreName,
  isSuperAdmin = false,
  isShopOwner,
  currentUser = null,
}) => {
  const { isOnline, pendingCount, queuedItems, isSimulated, syncBackoff, toggleSimulatedOffline, checkConnection } = useNetworkStatus();
  const [copied, setCopied] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [isSyncingDelta, setIsSyncingDelta] = useState(false);
  const [isRetryingPending, setIsRetryingPending] = useState(false);
  const [isRetryingQuotaCheck, setIsRetryingQuotaCheck] = useState(false);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const [showRedirectOption, setShowRedirectOption] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);
  const [copiedDbId, setCopiedDbId] = useState(false);
  const activeDbId = firebaseConfig.firestoreDatabaseId || MANAGED_FIRESTORE_DATABASE_ID;
  const activeProjectId = firebaseConfig.projectId || MANAGED_FIREBASE_PROJECT_ID;
  const [unauthorizedDomainInfo, setUnauthorizedDomainInfo] = useState<{
    hostname: string;
    consoleUrl: string;
  } | null>(null);
  const hasAuthorizedCloudUser = isAuthorizedCloudUser(firebaseUser as any);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    details: string;
    timestamp: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{
    label: string;
    percent: number;
  } | null>(null);

  // Standalone app clean URL that works on mobile phones
  const getCleanShareUrl = () => {
    if (typeof window !== 'undefined' && window.location.href.startsWith('http')) {
      return `${window.location.origin}${window.location.pathname}`;
    }
    return 'https://ais-pre-agpwmbkm7pzkfhwvkrsqrv-987405654779.europe-west2.run.app';
  };

  const [shareUrl, setShareUrl] = useState<string>(getCleanShareUrl());
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [urlInput, setUrlInput] = useState<string>(getCleanShareUrl());
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [showQrCode, setShowQrCode] = useState(false);
  const [showPinOnScreen, setShowPinOnScreen] = useState(false);
  const [includePinInWhatsApp, setIncludePinInWhatsApp] = useState(false);
  const [ownerUnlocked, setOwnerUnlocked] = useState(false);
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [ownerPinError, setOwnerPinError] = useState('');
  const [dismissTarget, setDismissTarget] = useState<{ id: string; type: string; description: string } | null>(null);
  const [dismissPinInput, setDismissPinInput] = useState('');
  const [dismissPinError, setDismissPinError] = useState('');
  const lastModalSyncAtRef = useRef<number>(0);
  const [confirmFullResync, setConfirmFullResync] = useState(false);

  const hasOwnerAccess =
    Boolean(isSuperAdmin) ||
    (isShopOwner ?? (currentUser ? isShopOwnerRole(currentUser) : true)) ||
    ownerUnlocked;

  useEffect(() => {
    if (!isOpen) {
      setOwnerUnlocked(false);
      setOwnerPinInput('');
      setOwnerPinError('');
    }
  }, [isOpen]);

  // Generate QR Code dynamically only when explicitly revealed
  useEffect(() => {
    let isMounted = true;
    if (!isOpen || !showQrCode || !shareUrl) {
      setQrCodeDataUrl('');
      return;
    }

    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (isMounted) setQrCodeDataUrl(url);
      })
      .catch((err) => {
        console.warn('QR code generation error:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, showQrCode, shareUrl]);

  if (!isOpen) return null;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSaveCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    let cleaned = urlInput.trim();
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
      cleaned = `https://${cleaned}`;
    }
    setShareUrl(cleaned);
    setIsEditingUrl(false);
  };

  const handleGoogleSignIn = async () => {
    if (isSigningInGoogle) return;
    setIsSigningInGoogle(true);
    setSyncFeedback(null);
    setUnauthorizedDomainInfo(null);
    try {
      const signedInUser = await signInWithGoogleForCloud();
      setShowRedirectOption(false);
      if (isAuthorizedCloudUser(signedInUser)) {
        setSyncFeedback({
          type: 'success',
          title: 'Google Cloud Account Connected',
          details:
            pendingCount > 0
              ? `Signed in as ${signedInUser.email}. Tap "Sync Now — Try Once (${pendingCount})" below whenever you are ready to upload queued records.`
              : `Signed in as ${signedInUser.email}. Cloud Firestore sync is now connected for your isolated store.`,
          timestamp: new Date().toLocaleTimeString(),
        });
      } else {
        setSyncFeedback({
          type: 'warning',
          title: 'Verified Google Account Required',
          details: `Signed in as ${signedInUser.email || 'unknown account'}, please use a verified Google account to sync with Cloud Firestore.`,
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      if (
        err?.isUnauthorizedDomain ||
        err?.code === 'auth/unauthorized-domain' ||
        err?.message?.includes('unauthorized-domain')
      ) {
        const host =
          err?.hostname ||
          (typeof window !== 'undefined' ? window.location.hostname : 'vercel.app');
        setUnauthorizedDomainInfo({
          hostname: host,
          consoleUrl: err?.consoleUrl || getFirebaseAuthConsoleUrl(),
        });
        setSyncFeedback({
          type: 'error',
          title: 'Vercel / Custom Domain Not Yet Authorized in Firebase',
          details: `Add "${host}" to Authorized domains in Firebase Authentication Settings (see quick fix steps below).`,
          timestamp: new Date().toLocaleTimeString(),
        });
      } else {
        if (
          err?.isPopupBlocked ||
          err?.code === 'auth/popup-blocked' ||
          err?.code === 'auth/cancelled-popup-request' ||
          err?.code === 'auth/popup-closed-by-user'
        ) {
          setShowRedirectOption(true);
        }
        setSyncFeedback({
          type: 'error',
          title: 'Google Sign-In Cancelled or Failed',
          details: err?.message || 'Could not complete Google Sign-In. Allow popups or try Redirect Sign-In below.',
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    if (isSigningInGoogle) return;
    setIsSigningInGoogle(true);
    setSyncFeedback(null);
    setUnauthorizedDomainInfo(null);
    try {
      await signInWithGoogleRedirectForCloud();
    } catch (err: any) {
      setIsSigningInGoogle(false);
      setSyncFeedback({
        type: 'error',
        title: 'Redirect Sign-In Failed',
        details: err?.message || 'Could not start Google redirect sign-in.',
        timestamp: new Date().toLocaleTimeString(),
      });
    }
  };

  const handleRetryPendingQueue = async () => {
    if (!onTriggerSync || isRetryingPending || isUploading || isPulling) return;
    if (isQuotaExceeded || getIsQuotaExceeded()) {
      setSyncFeedback({
        type: 'warning',
        title: 'Local Cache Mode Active (Daily Quota Reached)',
        details: `Cloud Firestore daily free quota is reached. Your ${pendingCount} queued record(s) stay safely saved in local storage and IndexedDB until quota resets.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!hasAuthorizedCloudUser) {
      setSyncFeedback({
        type: 'warning',
        title: 'Google Sign-In Required for Cloud Sync',
        details: `Please sign in with your verified Google account below to upload your ${pendingCount} queued record(s).`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    const online = await checkConnection();
    if (!online) {
      setSyncFeedback({
        type: 'error',
        title: 'Cannot Retry Sync — Device Offline',
        details: 'Reconnect to Wi-Fi or mobile data, then tap "Sync Now — Try Once" again. Your queued records remain safely stored locally.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    setIsRetryingPending(true);
    setSyncFeedback(null);
    try {
      // Strictly 1 single upload attempt per tap
      const result = await onTriggerSync({ manual: true });
      if (result && typeof result === 'object') {
        const skippedCount = Number(result.skippedCount || 0);
        if (result.remainingCount === 0) {
          setSyncFeedback({
            type: 'success',
            title: 'Uploaded Successfully',
            details: `Uploaded Successfully! ${result.syncedCount} queued offline record${result.syncedCount === 1 ? '' : 's'} saved to Cloud Firestore.`,
            timestamp: new Date().toLocaleTimeString(),
          });
          if (onSyncCatalogComplete) onSyncCatalogComplete();
        } else if (skippedCount > 0 && !result.errorMessage) {
          setSyncFeedback({
            type: result.syncedCount > 0 ? 'warning' : 'error',
            title:
              result.syncedCount > 0
                ? 'Valid Records Uploaded — Restricted Items Skipped'
                : 'Restricted Items Require Owner/Admin Access',
            details:
              result.skippedSummary ||
              `Uploaded ${result.syncedCount} valid record(s); skipped ${skippedCount} Owner-only record(s).`,
            timestamp: new Date().toLocaleTimeString(),
          });
          if (result.syncedCount > 0 && onSyncCatalogComplete) onSyncCatalogComplete();
        } else {
          if (onSyncError) onSyncError();
          const isPermErr = String(result.errorMessage || '').toLowerCase().includes('permission') ||
            String(result.errorMessage || '').toLowerCase().includes('insufficient');
          const friendlyErr = isPermErr
            ? 'Missing permissions: ask the Shop Owner to add your exact email in Staff & tap Sync once, verify your email, and open the Owner invite link. Your records are still safe on this phone.'
            : result.errorMessage || 'Check connection and try again.';
          setSyncFeedback({
            type: 'error',
            title: 'Upload Stopped — Records Still Safe Locally',
            details: `Synced ${result.syncedCount} record(s); ${result.remainingCount} remaining safely on this phone. ${friendlyErr}`,
            timestamp: new Date().toLocaleTimeString(),
          });
        }
      } else {
        setSyncFeedback({
          type: 'success',
          title: 'Uploaded Successfully',
          details: 'Uploaded Successfully! Your queued offline records are now synced.',
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      if (onSyncError) onSyncError();
      const rawMsg = String(err?.message || '');
      const isPermErr = rawMsg.toLowerCase().includes('permission') || rawMsg.toLowerCase().includes('insufficient');
      setSyncFeedback({
        type: 'error',
        title: 'Upload Stopped — Records Still Safe Locally',
        details: isPermErr
          ? 'Missing permissions: ask the Shop Owner to add your exact email in Staff & tap Sync once, verify your email, and open the Owner invite link. Your records are still safe on this phone.'
          : rawMsg || 'Could not sync pending queue right now. Your local records remain safe.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsRetryingPending(false);
    }
  };

  const handleUploadAllToCloud = async () => {
    if (isUploading || isPulling || isSyncingDelta) return;
    const nowMs = Date.now();
    if (lastModalSyncAtRef.current > 0 && nowMs - lastModalSyncAtRef.current < MANUAL_RETRY_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((MANUAL_RETRY_COOLDOWN_MS - (nowMs - lastModalSyncAtRef.current)) / 1000));
      setSyncFeedback({
        type: 'warning',
        title: 'Sync Cooldown Active',
        details: `Please wait ${waitSec}s before pushing again to avoid duplicate Firestore writes.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!hasAuthorizedCloudUser) {
      setSyncFeedback({
        type: 'warning',
        title: 'Google Sign-In Required Before Pushing',
        details: 'Please sign in with your verified Google account below to push records to your store in Cloud Firestore.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSyncFeedback({
        type: 'error',
        title: 'Sync Did Not Run — Device Offline',
        details: 'Your internet connection appears offline. Local changes are safely stored on this device. Reconnect to Wi-Fi/data and tap "Push to Cloud".',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    lastModalSyncAtRef.current = nowMs;
    setIsUploading(true);
    setSyncFeedback(null);
    setUploadProgress({
      label: 'Checking for changed records to upload...',
      percent: 5,
    });

    try {
      // 1) Flush any queued offline changes first
      let queueSynced = 0;
      if (onTriggerSync && pendingCount > 0) {
        const qRes = await onTriggerSync({ manual: true });
        if (qRes && typeof qRes === 'object') {
          queueSynced = qRes.syncedCount || 0;
        }
      }

      // 2) Filter strictly to changed/new records since last sync cursor (never rewrite all 762+ unchanged items)
      const sid = activeStoreId || '';
      const productsCursor = sid ? getLastCatalogSync(sid) || getDeltaCursor(sid, 'products') : null;
      const salesCursor = sid ? getDeltaCursor(sid, 'transactions') : null;
      const customersCursor = sid ? getDeltaCursor(sid, 'customers') : null;
      const suppliersCursor = sid ? getDeltaCursor(sid, 'suppliers') : null;
      const expensesCursor = sid ? getDeltaCursor(sid, 'expenses') : null;
      const usersCursor = sid ? getDeltaCursor(sid, 'users') : null;

      const changedProducts = filterChangedRecordsSinceCursor(products, productsCursor);
      const changedUsers = filterChangedRecordsSinceCursor(allUsers || [], usersCursor);
      const changedSales = filterChangedRecordsSinceCursor(transactions, salesCursor).slice(0, 200);
      const changedCustomers = filterChangedRecordsSinceCursor(customers, customersCursor).slice(0, 200);
      const changedSuppliers = filterChangedRecordsSinceCursor(suppliers, suppliersCursor);
      const changedExpenses = filterChangedRecordsSinceCursor(expenses, expensesCursor).slice(0, 100);

      const targetSid = sid || undefined;
      let prodCount = 0;
      if (changedProducts.length > 0) {
        setUploadProgress({
          label: `Step 1/5: Uploading ${changedProducts.length} changed product(s)...`,
          percent: 15,
        });
        prodCount = await batchSaveProductsToCloud(
          changedProducts,
          (uploaded, total, batch, totalBatches) => {
            const pct = Math.min(55, 15 + Math.round((uploaded / Math.max(total, 1)) * 40));
            setUploadProgress({
              label: `Step 1/5: Uploaded batch ${batch}/${totalBatches} (${uploaded}/${total} changed products)`,
              percent: pct,
            });
          },
          targetSid
        );
      }

      let usersCount = 0;
      if (changedUsers.length > 0) {
        setUploadProgress({
          label: `Step 2/5: Syncing ${changedUsers.length} changed staff account(s)...`,
          percent: 62,
        });
        usersCount = await bulkUploadUsersToCloud(changedUsers, targetSid);
      }

      let salesCount = 0;
      if (changedSales.length > 0) {
        setUploadProgress({
          label: `Step 3/5: Syncing ${changedSales.length} changed sale(s)...`,
          percent: 70,
        });
        salesCount = await batchSaveTransactionsToCloud(
          changedSales,
          (uploaded, total, batch, totalBatches) => {
            setUploadProgress({
              label: `Step 3/5: Sales batch ${batch}/${totalBatches} (${uploaded}/${total})`,
              percent: 70 + Math.round((uploaded / Math.max(total, 1)) * 12),
            });
          },
          targetSid
        );
      }

      let customersCount = 0;
      if (changedCustomers.length > 0) {
        setUploadProgress({
          label: `Step 4/5: Syncing ${changedCustomers.length} changed customer(s)...`,
          percent: 84,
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
          label: `Step 5/5: Syncing ${changedExpenses.length} changed expense(s)...`,
          percent: 93,
        });
        expensesCount = await batchSaveExpensesToCloud(changedExpenses, undefined, targetSid);
      }

      const skippedCount =
        Math.max(0, products.length - changedProducts.length) +
        Math.max(0, transactions.length - changedSales.length) +
        Math.max(0, customers.length - changedCustomers.length) +
        Math.max(0, suppliers.length - changedSuppliers.length) +
        Math.max(0, expenses.length - changedExpenses.length) +
        Math.max(0, (allUsers?.length || 0) - changedUsers.length);

      const parts: string[] = [];
      if (queueSynced > 0) parts.push(`${queueSynced} queued`);
      if (prodCount > 0) parts.push(`${prodCount} products`);
      if (usersCount > 0) parts.push(`${usersCount} staff`);
      if (salesCount > 0) parts.push(`${salesCount} sales`);
      if (customersCount > 0) parts.push(`${customersCount} customers`);
      if (suppliersCount > 0) parts.push(`${suppliersCount} suppliers`);
      if (expensesCount > 0) parts.push(`${expensesCount} expenses`);

      clearQuotaExceeded();
      setSyncFeedback({
        type: 'success',
        title: parts.length > 0 ? 'Changed Records Synced' : 'Already Up to Date (0 Writes Needed)',
        details:
          parts.length > 0
            ? `Uploaded ${parts.join(', ')} to Cloud Firestore (skipped ${skippedCount} unchanged record(s) to save writes).`
            : `All ${skippedCount} local record(s) are already synced with Cloud Firestore — 0 duplicate writes performed.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      if (onSyncCatalogComplete) onSyncCatalogComplete();
    } catch (err: any) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
      }
      if (onSyncError) onSyncError();
      setSyncFeedback({
        type: 'error',
        title: isQuotaExceededError(err) ? 'Cloud Quota Reached — Saved Locally' : 'Cloud Sync Failed or Timed Out',
        details: isQuotaExceededError(err)
          ? 'Daily free Cloud Firestore quota was reached. Your data remains safely saved in Local Cache Mode.'
          : err?.message || 'Could not reach Cloud Firestore. Your local data is safe; check your internet connection and try again.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setUploadProgress(null);
      setIsUploading(false);
    }
  };

  const handleFullResyncFromCloud = async () => {
    if (!onFullResync) return;
    if (!hasAuthorizedCloudUser) {
      setSyncFeedback({
        type: 'warning',
        title: 'Google Sign-In Required',
        details: 'Sign in with your verified Google account first to run a full catalog re-sync.',
        timestamp: new Date().toLocaleTimeString(),
      });
      setConfirmFullResync(false);
      return;
    }
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSyncFeedback({
        type: 'error',
        title: 'Device Offline',
        details: 'Reconnect to Wi-Fi/data before running a full catalog re-sync.',
        timestamp: new Date().toLocaleTimeString(),
      });
      setConfirmFullResync(false);
      return;
    }
    setConfirmFullResync(false);
    lastModalSyncAtRef.current = Date.now();
    setIsPulling(true);
    setSyncFeedback(null);
    setUploadProgress({
      label: 'Running Full Re-Sync of entire product catalog & store records...',
      percent: 45,
    });
    try {
      const res = await onFullResync();
      setSyncFeedback({
        type: 'success',
        title: 'Full Re-Sync Complete',
        details: res && typeof res === 'object'
          ? `Re-synced ${res.productsCount} products, ${res.salesCount} sales, ${res.customersCount || 0} customers, ${res.suppliersCount || 0} suppliers, and ${res.expensesCount || 0} expenses. Incremental delta cursors refreshed.`
          : 'Full catalog re-synced from Cloud Firestore.',
        timestamp: new Date().toLocaleTimeString(),
      });
      if (onSyncCatalogComplete) onSyncCatalogComplete();
    } catch (err: any) {
      setSyncFeedback({
        type: 'error',
        title: 'Full Re-Sync Failed',
        details: err?.message || 'Could not complete full re-sync. Your local records are safe.',
        timestamp: new Date().toLocaleTimeString(),
      });
      if (onSyncError) onSyncError();
    } finally {
      setUploadProgress(null);
      setIsPulling(false);
    }
  };

  const [isRepairingModal, setIsRepairingModal] = useState(false);
  const [confirmModalRepair, setConfirmModalRepair] = useState(false);
  const [modalRepairBump, setModalRepairBump] = useState(0);
  const modalRepairCooldown = React.useMemo(
    () => getRepairResyncCooldownInfo(activeStoreId || undefined),
    [activeStoreId, modalRepairBump]
  );

  const handleModalRepairResync = async () => {
    if (!onRepairResync || isRepairingModal) return;
    setConfirmModalRepair(false);
    setIsRepairingModal(true);
    setSyncFeedback(null);
    setUploadProgress({ label: 'Running batched Repair / Full Resync (offline queue safe)...', percent: 4 });
    try {
      const res = await onRepairResync((prog) => {
        setUploadProgress({ label: prog.label, percent: prog.percent });
      });
      setModalRepairBump((n) => n + 1);
      if (res.rateLimited) {
        setSyncFeedback({
          type: 'warning',
          title: 'Repair Already Run Recently',
          details: `Rate-limited to protect quota. Next run available in ~${res.cooldownInfo.remainingHours}h.`,
          timestamp: new Date().toLocaleTimeString(),
        });
      } else {
        setSyncFeedback({
          type: res.errors.length > 0 && res.totalDocsRead === 0 ? 'error' : res.errors.length > 0 ? 'warning' : 'success',
          title: res.errors.length > 0 ? 'Repair Finished with Warning' : 'Repair / Full Resync Complete',
          details: `Synced ${res.counts.products} items, ${res.counts.transactions} sales (30d), ${res.counts.expenses} expenses & ${res.counts.cashTransactions} cash entries (${res.totalDocsRead} reads). Offline queue untouched.${res.errors.length > 0 ? ` (${res.errors[0]})` : ''}`,
          timestamp: new Date().toLocaleTimeString(),
        });
      }
      if (res.totalDocsRead > 0 && onSyncCatalogComplete) onSyncCatalogComplete();
    } catch (err: any) {
      setSyncFeedback({
        type: 'error',
        title: 'Repair Failed',
        details: err?.message || 'Could not complete batched repair. Offline queue remains safe.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setUploadProgress(null);
      setIsRepairingModal(false);
    }
  };

  const handlePullFromCloud = async () => {
    if (!onPullFromCloud) return;
    const nowMs = Date.now();
    if (lastModalSyncAtRef.current > 0 && nowMs - lastModalSyncAtRef.current < 30000) {
      const waitSec = Math.max(1, Math.ceil((30000 - (nowMs - lastModalSyncAtRef.current)) / 1000));
      setSyncFeedback({
        type: 'warning',
        title: 'Recently Synced',
        details: `Please wait ${waitSec}s before pulling from Cloud again.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!hasAuthorizedCloudUser) {
      setSyncFeedback({
        type: 'warning',
        title: 'Google Sign-In Required Before Pulling',
        details: 'Please sign in with your verified Google account below to pull records from your store in Cloud Firestore.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSyncFeedback({
        type: 'error',
        title: 'Pull Did Not Run — Device Offline',
        details: 'Your internet connection appears offline. Reconnect to Wi-Fi/data and tap "Pull from Cloud".',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    lastModalSyncAtRef.current = nowMs;
    setIsPulling(true);
    setSyncFeedback(null);
    setUploadProgress({
      label: 'Downloading & merging inventory, sales, and contacts from Cloud Firestore...',
      percent: 45,
    });
    try {
      const res = await onPullFromCloud();
      if (res && typeof res === 'object') {
        const totalPulledCount =
          res.productsCount +
          res.salesCount +
          (res.customersCount ?? 0) +
          (res.suppliersCount ?? 0) +
          (res.expensesCount ?? 0) +
          (res.usersCount ?? 0);
        if (totalPulledCount === 0) {
          setSyncFeedback({
            type: 'warning',
            title: 'Cloud Database Currently Empty (0 Items)',
            details: `No records were found in Cloud Firestore yet, so your ${products.length} local products and local records were kept untouched. Tap "Push to Cloud" to upload them now.`,
            timestamp: new Date().toLocaleTimeString(),
          });
        } else {
          setSyncFeedback({
            type: 'success',
            title: 'Cloud Pull Confirmed & Merged',
            details: `Pulled & safely merged ${res.productsCount} products, ${res.salesCount} sales, ${res.customersCount || 0} customers, ${res.suppliersCount || 0} suppliers, and ${res.expensesCount || 0} expenses.`,
            timestamp: new Date().toLocaleTimeString(),
          });
        }
      } else {
        setSyncFeedback({
          type: 'success',
          title: 'Cloud Pull Completed',
          details: 'Data pulled and synchronized from Cloud Firestore.',
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
      }
      if (onSyncError) onSyncError();
      setSyncFeedback({
        type: isQuotaExceededError(err) ? 'warning' : 'error',
        title: isQuotaExceededError(err) ? 'Cloud Quota Reached — Using Local Cache' : 'Failed to Pull from Cloud',
        details: isQuotaExceededError(err)
          ? 'Daily free Cloud Firestore read limit reached. Keeping your existing store data safely in Local Cache Mode.'
          : err?.message || 'Could not reach Cloud Firestore. Check your internet connection and try again.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setUploadProgress(null);
      setIsPulling(false);
    }
  };

  const handleSyncDelta = async () => {
    if (isSyncingDelta || isPulling || isUploading) return;
    const nowMs = Date.now();
    if (lastModalSyncAtRef.current > 0 && nowMs - lastModalSyncAtRef.current < 60000) {
      const waitSec = Math.max(1, Math.ceil((60000 - (nowMs - lastModalSyncAtRef.current)) / 1000));
      setSyncFeedback({
        type: 'warning',
        title: 'Recently Synced',
        details: `Please wait ${waitSec}s before checking for updates again.`,
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!hasAuthorizedCloudUser) {
      setSyncFeedback({
        type: 'warning',
        title: 'Google Sign-In Required',
        details: 'Please sign in with your verified Google account to check for cloud updates.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSyncFeedback({
        type: 'warning',
        title: 'Serving from Local Cache (Offline)',
        details: 'Your device is offline. Reconnect to fetch only new cloud changes.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }
    if (isQuotaExceeded || getIsQuotaExceeded()) {
      setSyncFeedback({
        type: 'warning',
        title: 'Local Cache Mode Active (Daily Quota Reached)',
        details: 'Cloud reads are paused until daily free quota resets so errors do not repeat. Local sales & inventory continue saving safely.',
        timestamp: new Date().toLocaleTimeString(),
      });
      return;
    }

    lastModalSyncAtRef.current = nowMs;
    setIsSyncingDelta(true);
    setSyncFeedback(null);
    try {
      const res = onSyncDelta
        ? await onSyncDelta()
        : await syncStoreIncrementalDeltaFromCloud(activeStoreId, { force: true, allowManual: true });
      const count = res && typeof res === 'object' ? res.syncedDocsCount || 0 : 0;
      setSyncFeedback({
        type: 'success',
        title: count > 0 ? `Synced ${count} Updated Record${count === 1 ? '' : 's'}` : 'Store Already Up to Date',
        details:
          count > 0
            ? `Fetched only ${count} new or modified document(s) using incremental delta cursors to save Firestore reads.`
            : 'No new cloud changes since your last sync. Local cache is completely up to date.',
        timestamp: new Date().toLocaleTimeString(),
      });
      if (onSyncCatalogComplete) onSyncCatalogComplete();
    } catch (err: any) {
      if (isQuotaExceededError(err)) {
        markQuotaExceeded();
      }
      setSyncFeedback({
        type: isQuotaExceededError(err) ? 'warning' : 'error',
        title: isQuotaExceededError(err) ? 'Cloud Quota Reached — Local Cache Safe' : 'Delta Sync Failed',
        details: isQuotaExceededError(err)
          ? 'Daily free quota reached. Operating smoothly in Local Cache Mode.'
          : err?.message || 'Could not check for incremental updates right now.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsSyncingDelta(false);
    }
  };

  const handleRetryCloudSyncFromQuota = async () => {
    if (isRetryingQuotaCheck || isSyncingDelta || isPulling || isUploading) return;
    setIsRetryingQuotaCheck(true);
    setSyncFeedback(null);
    try {
      if (onRetryCloudSyncCheck) {
        const res = await onRetryCloudSyncCheck();
        if (res && typeof res === 'object') {
          setSyncFeedback({
            type: res.ok ? 'success' : res.stillQuotaExceeded ? 'warning' : 'error',
            title: res.ok
              ? 'Cloud Sync Restored!'
              : res.stillQuotaExceeded
              ? 'Daily Quota Still Exhausted'
              : res.offline
              ? 'Device Still Offline'
              : 'Cloud Check Incomplete',
            details: res.message,
            timestamp: new Date().toLocaleTimeString(),
          });
        } else {
          setSyncFeedback({
            type: 'success',
            title: 'Cloud Check Completed',
            details: 'Stale quota flag cleared and Cloud Firestore re-tested safely.',
            timestamp: new Date().toLocaleTimeString(),
          });
        }
        return;
      }

      const probe = await verifyAndClearQuotaLock({ force: true, storeId: activeStoreId });
      if (probe.cleared) {
        setSyncFeedback({
          type: 'success',
          title: 'Cloud Sync Restored!',
          details: 'Single-document check succeeded. Local Cache Mode exited and normal delta sync resumed without touching your offline queue.',
          timestamp: new Date().toLocaleTimeString(),
        });
        if (onSyncCatalogComplete) onSyncCatalogComplete();
      } else if (probe.stillQuotaExceeded) {
        setSyncFeedback({
          type: 'warning',
          title: 'Daily Quota Still Exhausted',
          details: probe.error || 'Firestore is still returning quota exceeded. Your offline queue and local records remain safe.',
          timestamp: new Date().toLocaleTimeString(),
        });
      } else {
        setSyncFeedback({
          type: 'warning',
          title: probe.offline ? 'Could Not Reach Cloud' : 'Quota Lock Cleared',
          details: probe.error || 'Stale quota flag cleared. Reconnect to Wi-Fi/data to finish syncing.',
          timestamp: new Date().toLocaleTimeString(),
        });
      }
    } catch (err: any) {
      setSyncFeedback({
        type: 'error',
        title: 'Cloud Check Failed',
        details: err?.message || 'Could not test Firestore right now. Your offline queue remains safe.',
        timestamp: new Date().toLocaleTimeString(),
      });
    } finally {
      setIsRetryingQuotaCheck(false);
    }
  };

  const quotaLockInfo = getQuotaLockInfo();
  const isCurrentlyQuotaLocked = cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || getIsQuotaExceeded();

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh] my-auto">
        
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-slate-100 text-sm sm:text-base flex items-center gap-2 truncate">
                <span className="truncate">Cloud Sync & Multi-Phone Share</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-mono shrink-0 border ${
                    cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || getIsQuotaExceeded()
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : cloudSyncStatus === 'offline' || !isOnline
                      ? 'bg-slate-800 border-slate-600 text-slate-300'
                      : cloudSyncStatus === 'error'
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  }`}
                >
                  {cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || getIsQuotaExceeded()
                    ? 'Local Cache'
                    : cloudSyncStatus === 'offline' || !isOnline
                    ? 'Offline Cache'
                    : cloudSyncStatus === 'error'
                    ? 'Sync Retry'
                    : 'Live Cloud'}
                </span>
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || getIsQuotaExceeded()
                  ? 'Serving smoothly from Local Cache Mode until daily cloud quota resets'
                  : 'Connect and sync inventory in real time across worker mobile devices'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition shrink-0 ml-2"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        {!hasOwnerAccess ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-extrabold text-white">Store Owner PIN Required</h4>
                <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
                  Cloud Sync controls, Worker Pairing QR codes, Master Passcodes, and Emergency Rollbacks are restricted to the Store Owner.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const res = verifyStoreOwnerPin(ownerPinInput, allUsers, masterPin);
                  if (res.valid) {
                    setOwnerPinError('');
                    setOwnerUnlocked(true);
                  } else {
                    setOwnerPinError('Invalid Store Owner PIN.');
                    setOwnerPinInput('');
                  }
                }}
                className="max-w-xs mx-auto space-y-2.5 pt-1"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  value={ownerPinInput}
                  onChange={(e) => {
                    setOwnerPinError('');
                    setOwnerPinInput(e.target.value);
                  }}
                  placeholder="Enter Store Owner PIN"
                  className="w-full bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-center text-sm font-mono tracking-widest text-white focus:outline-none"
                />
                {ownerPinError && (
                  <p className="text-[11px] font-semibold text-rose-400">{ownerPinError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs rounded-xl transition cursor-pointer"
                >
                  Unlock Sync &amp; Pairing Hub
                </button>
              </form>
              {isCurrentlyQuotaLocked && (
                <div className="max-w-xs mx-auto pt-3 border-t border-slate-800 space-y-2">
                  <p className="text-[11px] text-amber-300/90">
                    Stuck in Local Cache Mode after a daily quota reset? Run a single 1-document check without losing any offline sales.
                  </p>
                  <button
                    type="button"
                    id="btn-worker-retry-cloud-sync-now"
                    onClick={handleRetryCloudSyncFromQuota}
                    disabled={isRetryingQuotaCheck}
                    className="w-full py-2 px-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRetryingQuotaCheck ? 'animate-spin' : ''}`} />
                    <span>{isRetryingQuotaCheck ? 'Checking Cloud...' : 'Retry Cloud Sync Now'}</span>
                  </button>
                  {syncFeedback && (
                    <div
                      role="status"
                      className={`text-[11px] rounded-xl px-2.5 py-2 border text-left ${
                        syncFeedback.type === 'success'
                          ? 'bg-emerald-950/70 border-emerald-600/70 text-emerald-100'
                          : 'bg-amber-950/70 border-amber-600/70 text-amber-100'
                      }`}
                    >
                      <strong className="block">{syncFeedback.title}</strong>
                      <span>{syncFeedback.details}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto flex-1">
          {/* Offline Visual Indicator Banner */}
          {!isOnline && (
            <div
              role="status"
              aria-live="polite"
              className="bg-amber-500/15 border-2 border-amber-500/60 p-4 rounded-2xl space-y-3 shadow-md animate-pulse"
            >
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/40">
                  <WifiOff className="w-4 h-4 text-amber-400" />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-amber-300 uppercase tracking-wider">
                      You are currently offline
                    </span>
                    {pendingCount > 0 && (
                      <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full font-mono">
                        {pendingCount} action{pendingCount === 1 ? '' : 's'} queued
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-amber-200/90 leading-relaxed font-semibold">
                    Any actions performed will only sync once a stable connection is re-established.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-amber-500/30 flex-wrap">
                <button
                  type="button"
                  onClick={async () => {
                    const recovered = await checkConnection();
                    if (recovered && onTriggerSync && !getIsQuotaExceeded()) {
                      onTriggerSync({ manual: true });
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-950 text-amber-300 hover:bg-slate-900 border border-amber-500/40 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Connection Now</span>
                </button>
                <button
                  type="button"
                  onClick={toggleSimulatedOffline}
                  className="px-3 py-1.5 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 border border-amber-500/30 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  {isSimulated ? 'Exit Simulated Offline' : 'Toggle Simulated Offline'}
                </button>
              </div>
            </div>
          )}

          {/* Quota Exceeded Alert Banner (if applicable) */}
          {isCurrentlyQuotaLocked && (
            <div className="bg-amber-950/80 border border-amber-700/80 p-3.5 sm:p-4 rounded-2xl space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="text-xs font-bold text-amber-200 flex items-center gap-2 flex-wrap">
                    <span>{isSuperAdmin ? 'Firestore Daily Free Read Quota Reached' : 'Offline Safe Mode Active'}</span>
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] px-2 py-0.5 rounded-full font-mono font-bold">
                      Offline Storage Safe
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/90 leading-relaxed">
                    {isSuperAdmin ? (
                      <>
                        The Google Cloud free tier daily read limit (50,000 reads/day) was flagged on this device
                        {quotaLockInfo.quotaLockedAt
                          ? ` at ${new Date(quotaLockInfo.quotaLockedAt).toLocaleTimeString()}`
                          : ''}
                        . <strong>Store POS terminal remains 100% active in Offline Local Storage Mode</strong>. All sales, receipts, worker loans, and inventory continue saving safely to this device.
                      </>
                    ) : (
                      <>
                        Cloud sync is temporarily paused while your store runs smoothly in <strong>Offline Local Storage Mode</strong>. All sales, receipts, and inventory updates continue saving safely to this device.
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-amber-300/80">
                    The local quota lock automatically expires after <strong>20 minutes</strong> or at <strong>midnight Pacific</strong>. If your quota has already reset, tap below to run <strong>one lightweight cloud check</strong> (1 document read) without clearing IndexedDB or losing any offline sales.
                  </p>
                  <div className="pt-1 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      id="btn-retry-cloud-sync-now"
                      onClick={handleRetryCloudSyncFromQuota}
                      disabled={isRetryingQuotaCheck || isSyncingDelta || isPulling || isUploading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 active:scale-95 disabled:opacity-60 text-slate-950 rounded-xl text-xs font-extrabold transition shadow-sm cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRetryingQuotaCheck ? 'animate-spin' : ''}`} />
                      <span>{isRetryingQuotaCheck ? 'Checking Cloud...' : 'Retry Cloud Sync Now'}</span>
                    </button>
                    {isSuperAdmin && (
                      <a
                        href={FIREBASE_UPGRADE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Upgrade Plan in Firebase Console</span>
                      </a>
                    )}
                  </div>
                  {!isSuperAdmin && (
                    <p className="text-[11px] text-amber-300/80">
                      Need immediate support? Contact +254 734 128 888 or rofanipos@gmail.com.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Millisecond Timestamp Sync Conflicts Panel */}
          {conflictCount > 0 && onOpenConflictAssistant && (
            <div className="bg-amber-950/60 border border-amber-500/70 p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <GitCompareArrows className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-amber-100">
                    {conflictCount} Millisecond Timestamp Conflict{conflictCount === 1 ? '' : 's'} Detected
                  </div>
                  <p className="text-[11px] text-amber-200/90 leading-relaxed">
                    Local edits and remote Cloud Firestore updates share the exact same millisecond timestamp. Compare both versions side-by-side to choose which to keep.
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="btn-modal-open-conflict-assistant"
                onClick={() => {
                  onClose();
                  onOpenConflictAssistant();
                }}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <GitCompareArrows className="w-3.5 h-3.5" />
                <span>Compare & Resolve ({conflictCount})</span>
              </button>
            </div>
          )}

          {/* Unsynced Offline Queue Panel (pendingSyncQueue) */}
          {pendingCount > 0 && (
            <div className="bg-orange-950/60 border border-orange-500/70 p-3.5 sm:p-4 rounded-2xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5 animate-pulse" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-orange-100 flex items-center gap-2 flex-wrap">
                      <span>{pendingCount} Unsynced Record{pendingCount === 1 ? '' : 's'} Waiting in Queue</span>
                      <span className="bg-orange-500 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black uppercase">
                        Saved Locally
                      </span>
                    </div>
                    <p className="text-[11px] text-orange-200/90 leading-relaxed">
                      {isQuotaExceeded || getIsQuotaExceeded()
                        ? 'Daily Firestore free quota reached — automatic retries are paused while all queued records stay safely saved in Local Cache Mode.'
                        : syncBackoff.autoPaused
                        ? 'Automatic retries paused after a connection error. Your queued sales & edits stay safely saved locally until you tap Retry below.'
                        : 'These offline or previously interrupted edits/sales are safely stored on this device and have not uploaded to Cloud Firestore yet.'}
                    </p>
                  </div>
                </div>

                {onTriggerSync && (
                  <button
                    type="button"
                    id="btn-modal-retry-all-pending-syncs"
                    onClick={handleRetryPendingQueue}
                    disabled={isRetryingPending || isUploading || isPulling || isQuotaExceeded || getIsQuotaExceeded()}
                    className="px-3.5 py-2 bg-orange-500 hover:bg-orange-400 active:scale-95 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRetryingPending ? 'animate-spin' : ''}`} />
                    <span>
                      {isQuotaExceeded || getIsQuotaExceeded()
                        ? `Saved Locally (${pendingCount})`
                        : isRetryingPending
                        ? 'Uploading Once...'
                        : `Sync Now — Try Once (${pendingCount})`}
                    </span>
                  </button>
                )}
              </div>

              {queuedItems.length > 0 && (
                <div className="space-y-2 pt-1 border-t border-orange-800/40">
                  {dismissTarget && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const res = verifyStoreOwnerPin(dismissPinInput, allUsers, masterPin);
                        if (!res.valid) {
                          setDismissPinError('Owner/Admin access required — invalid Owner PIN.');
                          return;
                        }
                        removePendingSyncItem(dismissTarget.id);
                        setSyncFeedback({
                          type: 'success',
                          title: 'Queue Item Removed',
                          details: `Removed "${dismissTarget.description}" with Owner PIN approval.`,
                          timestamp: new Date().toLocaleTimeString(),
                        });
                        setDismissTarget(null);
                        setDismissPinInput('');
                        setDismissPinError('');
                      }}
                      className="bg-slate-950 border border-rose-500/50 rounded-xl p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-rose-300 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          Owner PIN to Remove Stuck Item
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDismissTarget(null);
                            setDismissPinInput('');
                            setDismissPinError('');
                          }}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          value={dismissPinInput}
                          onChange={(e) => {
                            setDismissPinInput(e.target.value.replace(/\D/g, '').slice(0, 8));
                            if (dismissPinError) setDismissPinError('');
                          }}
                          placeholder="Enter Owner PIN"
                          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      {dismissPinError && (
                        <p className="text-[11px] text-rose-400 font-semibold">{dismissPinError}</p>
                      )}
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto">
                    {queuedItems.slice(0, 50).map((item) => {
                      const isRestricted = isOwnerOnlyPendingSyncItem(item);
                      return (
                        <div
                          key={item.id}
                          className={`bg-slate-950/80 border rounded-lg px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${
                            isRestricted ? 'border-rose-500/60' : 'border-orange-700/40'
                          }`}
                        >
                          <span className="truncate text-slate-200 flex-1">
                            <strong className="text-orange-300 uppercase text-[10px] mr-1">{item.type}:</strong>
                            {isRestricted && (
                              <span className="mr-1 px-1 py-0.2 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-bold">
                                Owner Only
                              </span>
                            )}
                            {item.description}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[9px] text-slate-400 font-mono">
                              {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (hasOwnerAccess) {
                                  removePendingSyncItem(item.id);
                                  setSyncFeedback({
                                    type: 'success',
                                    title: 'Queue Item Removed',
                                    details: `Removed "${item.description}" from the offline queue.`,
                                    timestamp: new Date().toLocaleTimeString(),
                                  });
                                } else {
                                  setDismissPinInput('');
                                  setDismissPinError('');
                                  setDismissTarget(item);
                                }
                              }}
                              className="p-1 rounded bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white transition cursor-pointer"
                              title={hasOwnerAccess ? 'Remove from queue' : 'Owner PIN required to remove'}
                              aria-label={`Remove ${item.description}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Firebase Google Cloud Account Sign-In & Authorization Card */}
          {!hasAuthorizedCloudUser ? (
            <div className="space-y-3">
              <div className="bg-sky-950/70 border border-sky-500/70 p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Shield className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-sky-100">
                      {firebaseUser?.email
                        ? `Signed in as ${firebaseUser.email} (Email Verification Needed)`
                        : 'Sign in with Google to Enable Cloud Firestore Sync'}
                    </div>
                    <p className="text-[11px] text-sky-200/90 leading-relaxed">
                      {firebaseUser?.email
                        ? 'Your Google account email must be verified before Cloud Firestore sync can proceed.'
                        : 'Your local data is safe on this device. Sign in with your verified Google account to sync your private store across devices.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      id="btn-google-cloud-signin"
                      onClick={handleGoogleSignIn}
                      disabled={isSigningInGoogle}
                      className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-900 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <ShieldCheck className="w-4 h-4 text-sky-600" />
                      <span>{isSigningInGoogle ? 'Signing in...' : firebaseUser?.email ? 'Switch Google Account' : 'Sign in with Google'}</span>
                    </button>
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={() => signOutFromCloud().catch(() => {})}
                        className="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition cursor-pointer"
                      >
                        Sign Out
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    id="btn-google-cloud-redirect-signin"
                    onClick={handleGoogleRedirectSignIn}
                    disabled={isSigningInGoogle}
                    className={`text-[10px] font-semibold underline transition cursor-pointer ${
                      showRedirectOption ? 'text-amber-300 hover:text-amber-200' : 'text-sky-300/80 hover:text-sky-200'
                    }`}
                  >
                    Popup blocked on mobile/Vercel? Sign in via Redirect
                  </button>
                </div>
              </div>

              {unauthorizedDomainInfo && (
                isSuperAdmin ? (
                  <div className="bg-amber-950/75 border-2 border-amber-500/75 p-3.5 sm:p-4 rounded-2xl space-y-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="font-extrabold text-amber-200">
                          Action Needed: Authorize Your Vercel Domain in Firebase Console
                        </div>
                        <p className="text-[11px] text-amber-100/90 leading-relaxed">
                          Firebase blocks Google Sign-In on new deployment URLs until the domain is allowlisted:
                        </p>
                        <ol className="list-decimal list-inside space-y-1 text-[11px] text-amber-100/90 pt-0.5">
                          <li>Copy your exact domain below.</li>
                          <li>Open <strong>Firebase Auth Settings</strong> → scroll to <strong>Authorized domains</strong> → click <strong>Add domain</strong>.</li>
                          <li>Paste the domain (and optionally <code className="bg-slate-900 px-1 rounded text-amber-300">vercel.app</code>) and click <strong>Add</strong>, then retry sign-in.</li>
                        </ol>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-950 border border-amber-700/60 rounded-xl px-3 py-2 font-mono text-[11px] text-amber-200">
                      <span className="truncate flex-1 select-all">{unauthorizedDomainInfo.hostname}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(unauthorizedDomainInfo.hostname);
                          setCopiedHost(true);
                          setTimeout(() => setCopiedHost(false), 2000);
                        }}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-sans font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedHost ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHost ? 'Copied!' : 'Copy Domain'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={unauthorizedDomainInfo.consoleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Firebase Auth Settings</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={isSigningInGoogle}
                        className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSigningInGoogle ? 'animate-spin' : ''}`} />
                        <span>Try Sign-In Again</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-950/75 border border-amber-500/60 p-3.5 rounded-2xl text-xs text-amber-100 space-y-1.5">
                    <div className="font-bold text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Sign-In Domain Pending Configuration</span>
                    </div>
                    <p className="text-[11px] text-amber-200/90 leading-relaxed">
                      Sign-in for this store domain is being configured. Please contact Rofani POS Support (+254 734 128 888 / rofanipos@gmail.com) if sign-in is unavailable.
                    </p>
                  </div>
                )
              )}
            </div>
          ) : (
            <div className="bg-emerald-950/40 border border-emerald-700/50 px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-xs flex-wrap">
              <div className="flex items-center gap-2 min-w-0 text-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate">
                    Cloud Auth Verified: <strong className="text-white">{firebaseUser?.email}</strong>
                  </div>
                  {(activeStoreName || activeStoreId) && (
                    <div className="text-[10px] text-emerald-300/80 font-mono truncate">
                      Isolated Store: {activeStoreName ? `${activeStoreName} ` : ''}({activeStoreId || firebaseUser?.uid})
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSigningInGoogle}
                  className="text-[11px] text-emerald-300 hover:text-white font-semibold cursor-pointer"
                >
                  Switch Account
                </button>
                <button
                  type="button"
                  onClick={() => signOutFromCloud().catch(() => {})}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-[11px] font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {/* Live Sync Status Banner */}
          <div className={`p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
            cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded
              ? 'bg-amber-950/40 border-amber-800/60'
              : cloudSyncStatus === 'offline' || !isOnline
              ? 'bg-slate-950/80 border-slate-800'
              : cloudSyncStatus === 'error'
              ? 'bg-rose-950/40 border-rose-800/60'
              : 'bg-gradient-to-r from-sky-950/90 to-blue-950/90 border-sky-800/80'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full shrink-0 ${
                cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded
                  ? 'bg-amber-400'
                  : cloudSyncStatus === 'offline' || !isOnline
                  ? 'bg-slate-500'
                  : cloudSyncStatus === 'error'
                  ? 'bg-rose-500'
                  : isUploading || isPulling || cloudSyncStatus === 'syncing'
                  ? 'bg-sky-400 animate-pulse'
                  : 'bg-emerald-400'
              }`} />
              <div>
                <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5 flex-wrap">
                  <Radio className={`w-3.5 h-3.5 ${
                    cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded
                      ? 'text-amber-400'
                      : cloudSyncStatus === 'offline' || !isOnline
                      ? 'text-slate-400'
                      : cloudSyncStatus === 'error'
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`} />
                  {cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded
                    ? 'Local Cache Mode Active (Daily Quota Reached)'
                    : cloudSyncStatus === 'offline' || !isOnline
                    ? 'Local Cache Mode Active (Offline)'
                    : isUploading || isPulling || cloudSyncStatus === 'syncing'
                    ? 'Syncing with Cloud Firestore...'
                    : cloudSyncStatus === 'error'
                    ? 'Local Cache Active — Tap Push or Pull to Retry Cloud Sync'
                    : 'Live Cloud Sync Active'}
                </div>
                <p className="text-[11px] text-slate-300 flex items-center gap-2 flex-wrap">
                  <span>
                    {cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || cloudSyncStatus === 'offline' || !isOnline
                      ? `Serving ${products.length} products from local cache.`
                      : `${products.length} products ready (10m smart cache + delta updates).`}
                  </span>
                  {lastSyncedTime && (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-mono text-[10px]">
                      <Clock className="w-3 h-3" />
                      Last synced: {lastSyncedTime}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              <button
                type="button"
                onClick={handleSyncDelta}
                disabled={isSyncingDelta || isPulling || isUploading || isQuotaExceeded || getIsQuotaExceeded()}
                className="px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 active:scale-95 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/40 shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                title="Fetch only changed products, sales, expenses, and staff since last sync"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingDelta ? 'animate-spin' : ''}`} />
                <span>{isSyncingDelta ? 'Checking...' : 'Sync Changes'}</span>
              </button>
              {onPullFromCloud && (
                <button
                  type="button"
                  onClick={handlePullFromCloud}
                  disabled={isPulling || isUploading || isSyncingDelta}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 font-bold text-xs rounded-xl border border-slate-700 shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  title="Delta pull: fetches only records updated since lastSyncAt"
                >
                  <Download className={`w-4 h-4 ${isPulling ? 'animate-spin' : ''}`} />
                  <span>{isPulling ? 'Syncing...' : 'Pull Updates'}</span>
                </button>
              )}
              {onRepairResync && !confirmModalRepair && (
                <button
                  type="button"
                  onClick={() => setConfirmModalRepair(true)}
                  disabled={isPulling || isUploading || isSyncingDelta || isRepairingModal || modalRepairCooldown.isOnCooldown}
                  className="px-2.5 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 text-emerald-300 font-bold text-xs rounded-xl border border-emerald-500/40 shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  title={
                    modalRepairCooldown.isOnCooldown
                      ? `Already repaired today. Next allowed in ~${modalRepairCooldown.remainingHours}h.`
                      : 'One-time batched repair for Cash-in-Hand, 30-day sales history & stock counts (keeps offline queue intact).'
                  }
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {isRepairingModal
                      ? 'Repairing...'
                      : modalRepairCooldown.isOnCooldown
                      ? `Repaired (${modalRepairCooldown.remainingHours}h)`
                      : 'Repair / Full Resync (Once)'}
                  </span>
                </button>
              )}
              {onRepairResync && confirmModalRepair && (
                <div className="flex items-center gap-1.5 bg-emerald-950/70 border border-emerald-500/50 rounded-xl px-2 py-1">
                  <span className="text-[10px] font-bold text-emerald-200 whitespace-nowrap">Run batched repair?</span>
                  <button
                    type="button"
                    onClick={handleModalRepairResync}
                    className="px-2 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[10px] rounded-lg cursor-pointer"
                  >
                    Run Once
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmModalRepair(false)}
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
                  disabled={isPulling || isUploading || isSyncingDelta || isRepairingModal}
                  className="px-2.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 text-amber-300 font-bold text-xs rounded-xl border border-amber-500/40 shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  title="Re-downloads the entire catalog from Firestore (uses more reads). Only use when items appear out of sync."
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Full Re-Sync</span>
                </button>
              )}
              {onFullResync && confirmFullResync && (
                <div className="flex items-center gap-1.5 bg-amber-950/70 border border-amber-500/50 rounded-xl px-2 py-1">
                  <span className="text-[10px] font-bold text-amber-200 whitespace-nowrap">Re-read all?</span>
                  <button
                    type="button"
                    onClick={handleFullResyncFromCloud}
                    disabled={isPulling || isUploading || isSyncingDelta}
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
                onClick={handleUploadAllToCloud}
                disabled={isUploading || isPulling || isSyncingDelta}
                className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <UploadCloud className={`w-4 h-4 ${isUploading ? 'animate-spin' : ''}`} />
                <span>{isUploading ? 'Uploading...' : 'Push to Cloud'}</span>
              </button>
            </div>
          </div>

          {/* Local Cache vs Cloud Sync Mode Card */}
          {(() => {
            const cacheSummary = getStoreCacheSummary(activeStoreId);
            const servingLocalOnly =
              cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || getIsQuotaExceeded() || cloudSyncStatus === 'offline' || !isOnline;
            return (
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-bold text-slate-200">
                    <HardDrive className={`w-4 h-4 ${servingLocalOnly ? 'text-amber-400' : 'text-sky-400'}`} />
                    <span>
                      {servingLocalOnly ? 'Serving Data from Local Cache' : 'Local Cache + Incremental Delta Sync'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300">
                    {cacheSummary.lastProductSyncIso
                      ? `Delta Cursor: ${new Date(cacheSummary.lastProductSyncIso).toLocaleString()}`
                      : cacheSummary.hasDeltaCursors
                      ? 'Delta Cursor Active'
                      : '24h Local Cache'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-400 block text-[10px]">Cached Products</span>
                    <strong className="font-mono text-slate-100 tabular-nums">{products.length}</strong>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-400 block text-[10px]">Cached Sales</span>
                    <strong className="font-mono text-slate-100 tabular-nums">{transactions.length}</strong>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-400 block text-[10px]">Cached Expenses</span>
                    <strong className="font-mono text-slate-100 tabular-nums">{expenses.length}</strong>
                  </div>
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5">
                    <span className="text-slate-400 block text-[10px]">Cached Staff</span>
                    <strong className="font-mono text-slate-100 tabular-nums">{allUsers.length}</strong>
                  </div>
                </div>

                {/* Connected Managed Firestore Database ID Verification Row (Super Admin only) */}
                {isSuperAdmin && (
                  <div className="bg-slate-900/90 border border-emerald-500/25 rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>Connected Firestore Database</span>
                          <span className="text-slate-500">• Project:</span>
                          <span className="font-mono text-sky-300">{activeProjectId}</span>
                          {activeStoreId && (
                            <>
                              <span className="text-slate-500">• Store:</span>
                              <span className="font-mono text-slate-200">{activeStoreId}</span>
                            </>
                          )}
                        </div>
                        <div className="font-mono text-[11px] font-bold text-emerald-300 truncate select-all">
                          {activeDbId}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.clipboard && window.isSecureContext) {
                          navigator.clipboard.writeText(activeDbId).catch(() => {});
                        }
                        setCopiedDbId(true);
                        window.setTimeout(() => setCopiedDbId(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer self-start sm:self-center"
                    >
                      {copiedDbId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-sky-400" />}
                      <span>{copiedDbId ? 'Copied' : 'Copy DB ID'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {uploadProgress && (
            <div className="bg-sky-950/80 border border-sky-500/60 text-sky-100 text-xs p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold min-w-0">
                  <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                  <span className="truncate">{uploadProgress.label}</span>
                </div>
                <span className="font-mono font-bold text-sky-300 shrink-0">{uploadProgress.percent}%</span>
              </div>
              <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-sky-800/60">
                <div
                  className="bg-sky-400 h-full transition-all duration-300 rounded-full"
                  style={{ width: `${Math.max(4, uploadProgress.percent)}%` }}
                />
              </div>
            </div>
          )}

          {syncFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`text-xs p-3.5 rounded-xl border flex items-start gap-2.5 ${
                syncFeedback.type === 'success'
                  ? 'bg-emerald-950/80 border-emerald-600/80 text-emerald-100'
                  : syncFeedback.type === 'warning'
                  ? 'bg-amber-950/80 border-amber-600/80 text-amber-100'
                  : 'bg-rose-950/80 border-rose-600/80 text-rose-100'
              }`}
            >
              {syncFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    syncFeedback.type === 'warning' ? 'text-amber-400' : 'text-rose-400'
                  }`}
                />
              )}
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-extrabold">{syncFeedback.title}</span>
                  <span className="text-[10px] font-mono opacity-80">{syncFeedback.timestamp}</span>
                </div>
                <p className="text-[11px] leading-relaxed opacity-95">{syncFeedback.details}</p>
              </div>
            </div>
          )}

          {/* Emergency Backup Rollback inside CloudSyncModal */}
          {(() => {
            const backups = findRecoverableBackups();
            if (backups.length === 0) return null;
            const largest = backups[0];
            const hasMoreThanCurrent = largest.productsCount > products.length;

            return (
              <div
                className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
                  hasMoreThanCurrent
                    ? 'bg-amber-950/60 border-amber-500/80 text-amber-100 shadow-lg shadow-amber-950/40'
                    : 'bg-slate-950/80 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <History
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      hasMoreThanCurrent ? 'text-amber-400' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                      <span>Emergency Inventory Rollback</span>
                      {hasMoreThanCurrent && (
                        <span className="bg-amber-500 text-slate-950 text-[10px] px-2 py-0.5 rounded-full font-black uppercase">
                          {largest.productsCount} Items Available
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                      {hasMoreThanCurrent
                        ? `Found pre-pull snapshot "${largest.label}" with ${largest.productsCount} products from ${largest.formattedDate}. If pulling from cloud reduced your items to ${products.length}, click below to restore immediately.`
                        : `Stored local snapshots available (${backups.length} snapshots found). Current items: ${products.length}.`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="btn-modal-restore-largest-snapshot"
                  onClick={async () => {
                    if (onEmergencyRestore) {
                      const ok = await onEmergencyRestore(largest.key);
                      if (ok) {
                        setSyncFeedback({
                          type: 'success',
                          title: `Restored ${largest.productsCount} Products`,
                          details: `Restored ${largest.productsCount} products from ${largest.label}! Now tap "Push to Cloud" to sync all items safely.`,
                          timestamp: new Date().toLocaleTimeString(),
                        });
                      }
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                    hasMoreThanCurrent
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm active:scale-95'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore {largest.productsCount} Items</span>
                </button>
              </div>
            );
          })()}

          {/* Quick Connect & Scan QR Code Section */}
          <div className="bg-slate-950 border border-slate-800 p-4 sm:p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-sky-400" />
                Connect Worker Phones & Sync
              </h4>
              <button
                type="button"
                id="btn-toggle-worker-sync-qr"
                aria-expanded={showQrCode}
                onClick={() => setShowQrCode((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-1.5 cursor-pointer transition shrink-0"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{showQrCode ? 'Hide QR' : 'Show QR'}</span>
              </button>
            </div>

            {/* QR Code Card Display (hidden by default to avoid accidental exposure/screenshots) */}
            {!showQrCode ? (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 text-sky-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-bold text-slate-200">
                      Worker Pairing QR Hidden
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Tap <strong className="text-slate-200">Show QR</strong> only when a staff phone is ready to scan and pair with {activeStoreName || 'this store'}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrCode(true)}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition active:scale-95"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Show QR</span>
                </button>
              </div>
            ) : (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                {qrCodeDataUrl ? (
                  <div className="p-2 bg-white rounded-xl shadow-md shrink-0">
                    <img
                      src={qrCodeDataUrl}
                      alt="Scan to open ROFANI POS on mobile phone"
                      className="w-32 h-32 sm:w-36 sm:h-36 object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-32 h-32 sm:w-36 sm:h-36 bg-slate-800 rounded-xl flex items-center justify-center text-slate-500 shrink-0">
                    <QrCode className="w-10 h-10 animate-pulse" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-100 flex items-center justify-center sm:justify-start gap-1.5">
                    <QrCode className="w-4 h-4 text-emerald-400" />
                    <span>Instant Phone Camera Scan</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Open your iPhone or Android camera and point it at this QR code. Tap the banner that pops up to open the live store terminal on your phone.
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-[11px] text-sky-300 font-mono">
                    <span>Master Passcode:</span>
                    <strong className="text-white font-bold bg-slate-800/90 px-1.5 py-0.5 rounded tracking-widest">
                      {showPinOnScreen ? (masterPin || 'Not Set') : '••••'}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setShowPinOnScreen(!showPinOnScreen)}
                      className="text-slate-400 hover:text-white p-0.5 transition cursor-pointer"
                      title={showPinOnScreen ? "Hide PIN" : "Reveal PIN"}
                      aria-label="Toggle Master PIN Visibility"
                    >
                      {showPinOnScreen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Share Link Copy & Customization Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Direct Web Link:</span>
                <button
                  onClick={() => {
                    setUrlInput(shareUrl);
                    setIsEditingUrl(!isEditingUrl);
                  }}
                  className="text-slate-400 hover:text-white flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  <Edit3 className="w-3 h-3 text-sky-400" />
                  <span>{isEditingUrl ? 'Cancel Edit' : 'Edit Domain / Vercel URL'}</span>
                </button>
              </div>

              {isEditingUrl ? (
                <form onSubmit={handleSaveCustomUrl} className="flex gap-2">
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://your-store.vercel.app"
                    className="flex-1 bg-slate-900 border border-sky-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-sky-500 font-mono"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Update
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/80 rounded-xl p-2 font-mono text-xs text-sky-300">
                  <span className="truncate flex-1 pl-1 select-all">{shareUrl}</span>
                  <button
                    onClick={handleCopyLink}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg font-sans font-bold text-xs transition flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Share Buttons & Security Guard */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] px-1 text-slate-400">
                <span className="flex items-center gap-1 text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Master PIN hidden from WhatsApp</span>
                </span>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-400 hover:text-slate-300 select-none">
                  <input
                    type="checkbox"
                    checked={includePinInWhatsApp}
                    onChange={(e) => setIncludePinInWhatsApp(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                  />
                  <span className="text-[10px]">Include PIN (Not recommended)</span>
                </label>
              </div>

              {includePinInWhatsApp && (
                <div className="p-2 bg-amber-950/40 border border-amber-600/30 rounded-lg text-[10px] text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Security Warning: Sharing your Master PIN in WhatsApp chats gives full admin terminal access.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExportBusy}
                  aria-busy={isActionActive('share')}
                  onClick={() =>
                    runLockedAction(
                      'share',
                      () => {
                        const waUrl = `https://wa.me/?text=${encodeURIComponent(
                          includePinInWhatsApp
                            ? `Here is our ROFANI POS store terminal link: ${shareUrl}\nStore Master PIN: ${masterPin}`
                            : `Here is our ROFANI POS store terminal link: ${shareUrl}\n\n(Protected POS Terminal. Please sign in with your assigned employee PIN.)`
                        )}`;
                        const a = document.createElement('a');
                        a.href = waUrl;
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      },
                      { deferMs: 0 }
                    )
                  }
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-center py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm active:scale-95 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isActionActive('share') ? (
                    <DownProgressLabel text="Sharing..." />
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share via WhatsApp</span>
                    </>
                  )}
                </button>

                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 border border-slate-700 active:scale-95 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Test in New Tab</span>
                </a>
              </div>
            </div>

            {/* Security Lock Notice */}
            <div className="p-3 bg-purple-950/40 border border-purple-800/40 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-purple-900/80 text-purple-300 flex items-center justify-center shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-purple-200 flex items-center gap-1.5 truncate">
                    <span>Protected by Store Master Passcode</span>
                    <span className="font-mono bg-purple-900/60 text-purple-300 text-[10px] px-1.5 py-0.5 rounded">●●●●</span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">
                    {requirePinOnStartup ? 'App locks on load. Workers must enter PIN.' : 'PIN protection on load is optional.'}
                  </p>
                </div>
              </div>

              {onLockNow && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                  className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[10px] font-bold transition shrink-0 flex items-center gap-1 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>Lock Terminal</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Real-Time Sync Guide */}
          <div className="bg-slate-950/70 border border-slate-800/80 p-3.5 rounded-2xl space-y-2 text-xs text-slate-300">
            <div className="font-bold text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              Real-Time Stock Synchronization Features:
            </div>
            <ul className="space-y-1.5 text-[11px] text-slate-400 list-disc list-inside">
              <li>
                <strong className="text-slate-200">Instant Stock Decrement:</strong> Sales completed on any worker's phone immediately reduce inventory everywhere in real time.
              </li>
              <li>
                <strong className="text-slate-200">Live Item Updates:</strong> Adding products, restocking, or price changes synchronize automatically to all cashier devices.
              </li>
              <li>
                <strong className="text-slate-200">Worker Role & Attribution:</strong> Workers log in with their assigned PIN so sales and commissions are accurately tracked.
              </li>
              <li>
                <strong className="text-slate-200">Home Screen App (PWA):</strong> Workers can tap "Add to Home Screen" in their mobile browser to use it like a native phone app.
              </li>
            </ul>
          </div>
        </div>
        )}

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
          <span className="flex items-center gap-1.5 truncate">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded || !isOnline
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            />
            <span className="truncate">
              {cloudSyncStatus === 'quota_exceeded' || isQuotaExceeded
                ? 'Serving from Local Cache (Quota Safe)'
                : cloudSyncStatus === 'offline' || !isOnline
                ? 'Serving from Local Cache (Offline Safe)'
                : 'Live Cloud Sync Active'}
            </span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold transition cursor-pointer shrink-0 ml-2"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};
