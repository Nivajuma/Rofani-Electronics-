import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  Download,
  Settings,
  History,
  ShieldCheck,
  RefreshCw,
  LogOut,
  Calendar,
  X,
  Database,
  FileText,
  ExternalLink,
  Copy,
  Check,
  ShieldAlert
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  signInWithGoogleForGmail,
  getGmailAccessToken,
  getGmailUserEmail,
  clearGmailAccessToken,
  logoutGmail,
  getBackupSettings,
  saveBackupSettings,
  sendBackupEmailViaGmail,
  sanitizeProductsForEmailBackup,
  emitBackupEmailSentEvent,
  BackupSettings
} from '../../lib/gmailService';
import { getFirebaseAuthConsoleUrl } from '../../lib/firebase';
import { Product, Transaction, Customer, Supplier, Expense, CashTransaction, User as POSUser } from '../../types';
import { playBackupSuccessSound } from '../../utils/uiFeedback';
import {
  recordLastBackupMeta,
  buildCompleteStoreBackupPayload,
  buildHumanReadableStoreSummaryCSV,
  getLocalBackupDateString,
  getStoreBackupFileName,
  shareOrEmailStoreBackup,
} from '../../utils/storeBackup';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { useCurrency } from '../../utils/currency';
import { ErrorBoundary } from '../ErrorBoundary';
import { useExportShareLock, downloadBlobFile } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';

const asCleanString = (val: unknown): string => (typeof val === 'string' ? val.trim() : '');
const isStringValue = (val: unknown): boolean => typeof val === 'string';

interface DailyEmailBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  transactions: Transaction[];
  customers: Customer[];
  suppliers: Supplier[];
  expenses: Expense[];
  allUsers?: POSUser[];
  cashTransactions?: CashTransaction[];
  storeId?: string;
  storeName?: string;
  accountEmail?: string;
  confirmedBackupEmail?: string;
  backupEmailConfirmed?: boolean;
  onConfirmBackupEmail?: (email: string, autoBackupEnabled?: boolean) => Promise<void> | void;
  onNotification?: (msg: string, type: 'success' | 'error') => void;
}

export const DailyEmailBackupModal: React.FC<DailyEmailBackupModalProps> = ({
  isOpen,
  onClose,
  products,
  transactions,
  customers,
  suppliers,
  expenses,
  allUsers = [],
  cashTransactions = [],
  storeId = '',
  storeName = 'Rofani POS',
  accountEmail = '',
  confirmedBackupEmail = '',
  backupEmailConfirmed = false,
  onConfirmBackupEmail,
  onNotification,
}) => {
  const { formatMoney } = useCurrency();
  const [settings, setSettings] = useState<BackupSettings>(getBackupSettings);
  const [recipientInput, setRecipientInput] = useState<string>(() => {
    const initial = getBackupSettings();
    const localSaved = safeGetJSON<string>('rofani_pos_backup_email', '', isStringValue);
    return (
      asCleanString(confirmedBackupEmail) ||
      asCleanString(localSaved) ||
      asCleanString(initial.recipientEmail) ||
      asCleanString(accountEmail)
    );
  });
  const [isEditingRecipient, setIsEditingRecipient] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [connectedGmailEmail, setConnectedGmailEmail] = useState<string | null>(() => getGmailUserEmail());
  const [accessToken, setAccessToken] = useState<string | null>(() => getGmailAccessToken());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();
  const [sendNotice, setSendNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [unauthorizedDomainInfo, setUnauthorizedDomainInfo] = useState<{ hostname: string; consoleUrl: string } | null>(null);
  const [showPopupFallbackActions, setShowPopupFallbackActions] = useState(false);
  const [needsAuthRefresh, setNeedsAuthRefresh] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [showConfirmSendDialog, setShowConfirmSendDialog] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const showNoticeBanner = (notice: { type: 'success' | 'error' | 'info'; message: string } | null) => {
    setSendNotice(notice);
    if (notice && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Sync token and store's saved/confirmed email whenever modal opens or profile updates
  useEffect(() => {
    if (!isOpen) return;
    setAccessToken(getGmailAccessToken());
    setConnectedGmailEmail(getGmailUserEmail());
    setShowPopupFallbackActions(false);
    const latest = getBackupSettings();
    setSettings(latest);
    const localSaved = safeGetJSON<string>('rofani_pos_backup_email', '', isStringValue);
    const preferred =
      (backupEmailConfirmed ? asCleanString(confirmedBackupEmail) : '') ||
      asCleanString(confirmedBackupEmail) ||
      asCleanString(localSaved) ||
      asCleanString(latest.recipientEmail) ||
      asCleanString(accountEmail);
    if (preferred) {
      setRecipientInput(preferred);
    }
    setIsEditingRecipient(false);
  }, [isOpen, confirmedBackupEmail, backupEmailConfirmed, accountEmail]);

  if (!isOpen) return null;

  const trimmedRecipient = asCleanString(recipientInput);
  const isValidRecipientEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedRecipient);
  const localSavedConfirmed = safeGetJSON<string>('rofani_pos_backup_email', '', isStringValue);
  const savedSettingsEmail = asCleanString(settings.recipientEmail);
  const knownConfirmedEmail =
    (backupEmailConfirmed ? asCleanString(confirmedBackupEmail) : '') ||
    asCleanString(confirmedBackupEmail) ||
    asCleanString(localSavedConfirmed) ||
    (settings.recipientEmailConfirmed ||
    (settings.enabled && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(savedSettingsEmail))
      ? savedSettingsEmail
      : '') ||
    asCleanString(accountEmail);
  const isCurrentRecipientConfirmed = Boolean(
    isValidRecipientEmail &&
      knownConfirmedEmail &&
      trimmedRecipient.toLowerCase() === knownConfirmedEmail.toLowerCase()
  );

  const handleConnectGmail = async (forceSelectAccount = false, forceConsent = false) => {
    setIsConnecting(true);
    setSendNotice(null);
    setShowPopupFallbackActions(false);
    setNeedsAuthRefresh(false);
    try {
      const hintEmail =
        trimmedRecipient || asCleanString(accountEmail) || asCleanString(settings.recipientEmail);
      const { user, accessToken: token } = await signInWithGoogleForGmail({
        loginHint: hintEmail || undefined,
        forceSelectAccount,
        forceConsent,
      });
      setGoogleUser(user);
      setConnectedGmailEmail(user?.email || hintEmail || null);
      setAccessToken(token);
      setUnauthorizedDomainInfo(null);
      setNeedsAuthRefresh(false);
      setSendNotice({
        type: 'success',
        message: `Connected as ${user?.email || hintEmail || 'Google Account'}! Gmail sending is now authorized.`,
      });
    } catch (err: any) {
      console.error('Failed to sign in with Google:', err);
      if (
        err?.isUnauthorizedDomain ||
        err?.code === 'auth/unauthorized-domain' ||
        err?.message?.includes('unauthorized-domain')
      ) {
        setUnauthorizedDomainInfo({
          hostname: typeof window !== 'undefined' ? window.location.hostname : 'vercel.app',
          consoleUrl: err?.consoleUrl || getFirebaseAuthConsoleUrl(),
        });
        setShowPopupFallbackActions(true);
        setSendNotice({
          type: 'error',
          message: 'Firebase Error: unauthorized-domain. Add your domain to Firebase Authorized domains or tap "Share / Send via Gmail App" below.',
        });
      } else {
        setShowPopupFallbackActions(true);
        setSendNotice({
          type: 'error',
          message: err?.message || 'Google authorization was cancelled or could not be completed.',
        });
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await logoutGmail();
    } catch {
      clearGmailAccessToken();
    }
    setGoogleUser(null);
    setConnectedGmailEmail(null);
    setAccessToken(null);
    setSendNotice({
      type: 'info',
      message: 'Gmail disconnected. You will need to reconnect to send automated backup emails.',
    });
  };

  const handleSaveSettings = (updates: Partial<BackupSettings>) => {
    const activeEmail = trimmedRecipient || asCleanString(settings.recipientEmail);
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(activeEmail);
    const nextEnabled =
      typeof updates.enabled === 'boolean' ? updates.enabled : settings.enabled;
    const updated = saveBackupSettings({
      ...updates,
      ...(nextEnabled && hasValidEmail
        ? { recipientEmail: activeEmail, recipientEmailConfirmed: true }
        : {}),
    });
    setSettings(updated);
    if (nextEnabled && hasValidEmail) {
      safeSetJSON('rofani_pos_backup_email', activeEmail);
    }
    if (
      onConfirmBackupEmail &&
      (typeof updates.enabled === 'boolean' || (nextEnabled && hasValidEmail))
    ) {
      Promise.resolve(
        onConfirmBackupEmail(hasValidEmail ? activeEmail : '', updated.enabled)
      ).catch(() => {});
    }
    setSendNotice({
      type: 'success',
      message:
        nextEnabled && hasValidEmail
          ? `Email Auto Backup ON & trusted for ${activeEmail}.`
          : 'Backup preferences updated successfully.',
    });
    setTimeout(() => setSendNotice(null), 3500);
  };

  const handleSaveAndConfirmRecipientEmail = async () => {
    const cleanEmail = recipientInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setSendNotice({
        type: 'error',
        message: 'Please enter a valid recipient email address (e.g. name@gmail.com).',
      });
      return;
    }

    safeSetJSON('rofani_pos_backup_email', cleanEmail);
    const updated = saveBackupSettings({
      recipientEmail: cleanEmail,
      recipientEmailConfirmed: true,
    });
    setSettings(updated);
    setRecipientInput(cleanEmail);
    setIsEditingRecipient(false);
    setSendNotice({
      type: 'success',
      message: `Backup email confirmed and remembered (${cleanEmail}). Future backups run automatically.`,
    });
    setTimeout(() => setSendNotice(null), 4000);

    if (onConfirmBackupEmail) {
      Promise.resolve(onConfirmBackupEmail(cleanEmail, updated.enabled)).catch(() => {});
    }
  };

  // Compile lightweight email-safe database payload (strips oversized base64 product photos to prevent OOM crashes)
  const compileBackupPayload = () => {
    const safeProducts = sanitizeProductsForEmailBackup(products);
    const safeTransactions = Array.isArray(transactions) ? transactions.filter(Boolean) : [];
    const safeCustomers = Array.isArray(customers) ? customers.filter(Boolean) : [];
    const safeSuppliers = Array.isArray(suppliers) ? suppliers.filter(Boolean) : [];
    const safeExpenses = Array.isArray(expenses) ? expenses.filter(Boolean) : [];
    const safeCashTransactions = Array.isArray(cashTransactions) ? cashTransactions.filter(Boolean) : [];
    const safeUsers = Array.isArray(allUsers) ? allUsers.filter(Boolean) : [];
    const timestamp = new Date().toISOString();
    return {
      storeName: storeName || 'Rofani POS',
      backupGeneratedAt: timestamp,
      systemVersion: '2.5.0',
      databaseId: 'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014',
      summary: {
        totalProducts: safeProducts.length,
        totalTransactions: safeTransactions.length,
        totalCustomers: safeCustomers.length,
        totalSuppliers: safeSuppliers.length,
        totalExpenses: safeExpenses.length,
        totalCashTransactions: safeCashTransactions.length,
        totalEmployees: safeUsers.length,
        totalInventoryValueKSh: safeProducts.reduce(
          (sum, p) => sum + (Number(p?.sellingPrice) || 0) * (Number(p?.stockQuantity) || 0),
          0
        ),
        totalGrossSalesKSh: safeTransactions.reduce(
          (sum, t) => sum + (Number(t?.grandTotal) || 0),
          0
        ),
      },
      collections: {
        products: safeProducts,
        transactions: safeTransactions,
        customers: safeCustomers,
        suppliers: safeSuppliers,
        expenses: safeExpenses,
        cashTransactions: safeCashTransactions,
        employees: safeUsers.map((u) => ({
          id: u?.id,
          name: u?.name,
          email: u?.email,
          role: u?.role,
          phone: u?.phone,
          status: u?.status,
          commissionType: u?.commissionType,
        })),
      },
    };
  };

  // Generate HTML email body
  const generateEmailHtml = (payload: any) => {
    const todayStr = new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const inventoryValue = formatMoney(payload.summary.totalInventoryValueKSh);
    const grossSales = formatMoney(payload.summary.totalGrossSalesKSh);

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0f172a; color: #f8fafc; margin: 0; padding: 20px; }
          .container { max-width: 600px; margin: 0 auto; background-color: #1e293b; border-radius: 16px; border: 1px solid #334155; padding: 24px; }
          .header { border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 20px; }
          .title { font-size: 22px; font-weight: 800; color: #38bdf8; margin: 0; }
          .subtitle { font-size: 13px; color: #94a3b8; margin-top: 4px; }
          .badge { display: inline-block; background-color: #0369a1; color: #e0f2fe; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: bold; margin-bottom: 12px; }
          .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 16px 0; }
          .stat-box { background-color: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 12px; }
          .stat-label { font-size: 11px; color: #94a3b8; text-transform: uppercase; font-weight: bold; }
          .stat-value { font-size: 18px; font-weight: 800; color: #38bdf8; margin-top: 4px; font-family: monospace; }
          .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #334155; font-size: 11px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <span class="badge">Daily Automated Backup</span>
            <h1 class="title">${(storeName || 'Rofani POS').toUpperCase()}</h1>
            <p class="subtitle">Official Daily Store Database Snapshot • ${todayStr}</p>
          </div>

          <p style="font-size: 14px; line-height: 1.5; color: #e2e8f0;">
            Hello Store Owner,
            <br><br>
            Your daily store data backup for <b>${todayStr}</b> has been compiled and is securely attached to this email as a valid JSON database backup file.
          </p>

          <div class="stats-grid">
            <div class="stat-box">
              <div class="stat-label">Active Catalog Items</div>
              <div class="stat-value">${payload.summary.totalProducts.toLocaleString()} Items</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Total Transactions</div>
              <div class="stat-value">${payload.summary.totalTransactions.toLocaleString()} Sales</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Stock Valuation</div>
              <div class="stat-value">${inventoryValue}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Cumulative Sales</div>
              <div class="stat-value">${grossSales}</div>
            </div>
          </div>

          <div style="background-color: #022c22; border: 1px solid #059669; border-radius: 10px; padding: 14px; margin-top: 16px;">
            <div style="font-size: 12px; font-weight: bold; color: #34d399;">✓ Backup Files Attached: ${todayStr}</div>
            <div style="font-size: 11px; color: #a7f3d0; margin-top: 4px;">
              • <code>${getStoreBackupFileName(storeName || 'Rofani_POS', 'json', 'RofaniPOS_Backup')}</code>
              <br>• <code>${getStoreBackupFileName(storeName || 'Rofani_POS', 'csv', 'RofaniPOS_Summary')}</code>
              <br>Contains full verified records for Products, Inventory, Sales, Customers, Suppliers, and Expenses.
            </div>
          </div>

          <div class="footer">
            ROFANI POS System • Generated Automatically for Store Operations
            <br>Keep this backup email for your financial and inventory auditing records.
          </div>
        </div>
      </body>
      </html>
    `;
  };

  const handleFallbackEmailAppShare = async () => {
    const targetRecipient =
      trimmedRecipient || asCleanString(settings.recipientEmail) || asCleanString(confirmedBackupEmail);
    try {
      setIsSending(true);
      const payload = buildCompleteStoreBackupPayload({
        storeName: storeName || 'Rofani POS',
        accountEmail: targetRecipient || accountEmail || '',
        products: Array.isArray(products) ? products : [],
        categories: [],
        transactions: Array.isArray(transactions) ? transactions : [],
        customers: Array.isArray(customers) ? customers : [],
        suppliers: Array.isArray(suppliers) ? suppliers : [],
        expenses: Array.isArray(expenses) ? expenses : [],
        attendanceRecords: [],
        allUsers: Array.isArray(allUsers) ? allUsers : [],
      });
      const res = await shareOrEmailStoreBackup({
        payload,
        recipientEmail: targetRecipient,
        preferNativeShare: true,
      });
      if (res.outcome !== 'cancelled') {
        playBackupSuccessSound();
        setShowPopupFallbackActions(false);
        setSendNotice({
          type: 'success',
          message:
            res.outcome === 'web_share'
              ? `✅ Backup file (${res.fileName}) shared via your device share sheet!`
              : `✅ Backup saved to Downloads (${res.fileName}) and opened in your email app! Attach the file and tap Send.`,
        });
      }
    } catch (err: any) {
      setSendNotice({
        type: 'error',
        message: err?.message || 'Could not open device email/share sheet. Use Download .JSON Backup below.',
      });
    } finally {
      setIsSending(false);
    }
  };

  // Trigger instant local .json download + native share / Gmail share fallback when direct email fails
  const triggerInstantDownloadAndShareFallback = async (params: {
    targetRecipient: string;
    jsonString: string;
    fileName: string;
    csvPayload: ReturnType<typeof buildCompleteStoreBackupPayload>;
    productsCount: number;
    transactionsCount: number;
    fileSizeKB: number;
    failureReason: string;
  }) => {
    const {
      targetRecipient,
      jsonString,
      fileName,
      csvPayload,
      productsCount,
      transactionsCount,
      fileSizeKB,
      failureReason,
    } = params;

    // 1. Immediately save .json snapshot to the device so data is never lost
    try {
      downloadBlobFile(jsonString, fileName, 'application/json');
      recordLastBackupMeta({
        timestamp: new Date().toISOString(),
        method: 'local_download',
        fileName,
        recipientEmail: targetRecipient || undefined,
        productsCount,
        categoriesCount: 0,
        salesCount: transactionsCount,
        customersCount: Array.isArray(customers) ? customers.length : 0,
        storeName,
      });
    } catch (dlErr) {
      console.error('Fallback local backup download error:', dlErr);
    }

    // 2. Open native Share Sheet or pre-filled Email / Gmail fallback without duplicating the download
    let shareOutcome: 'web_share' | 'mailto_fallback' | 'cancelled' | 'error' = 'mailto_fallback';
    try {
      const res = await shareOrEmailStoreBackup({
        payload: csvPayload,
        recipientEmail: targetRecipient,
        preferNativeShare: true,
        skipFallbackDownload: true,
      });
      shareOutcome = res.outcome;
    } catch (shareErr) {
      console.error('Fallback share/email error:', shareErr);
      shareOutcome = 'error';
    }

    const fallbackSummary =
      shareOutcome === 'web_share'
        ? `Direct email not sent (${failureReason}). Saved ${fileName} & opened device share sheet.`
        : shareOutcome === 'cancelled'
        ? `Direct email not sent (${failureReason}). Saved ${fileName} to Downloads (share sheet cancelled).`
        : shareOutcome === 'mailto_fallback'
        ? `Direct email not sent (${failureReason}). Saved ${fileName} & opened your email app draft — attach the downloaded file and tap Send.`
        : `Direct email not sent (${failureReason}). Saved ${fileName} to your Downloads folder.`;

    const existingHistory = Array.isArray(settings.history) ? settings.history : [];
    const newHistoryEntry = {
      id: `hist_${Date.now()}`,
      timestamp: new Date().toISOString(),
      recipient: targetRecipient || 'Local Download',
      productsCount,
      transactionsCount,
      fileSizeKB,
      status: 'failed' as const,
      message: fallbackSummary,
    };

    const updatedSettings = saveBackupSettings({
      lastSentStatus: 'failed',
      lastSentMessage: fallbackSummary,
      history: [newHistoryEntry, ...existingHistory.slice(0, 9)],
    });

    setSettings(updatedSettings);
    setShowPopupFallbackActions(true);
    playBackupSuccessSound();
    showNoticeBanner({
      type: 'error',
      message: fallbackSummary,
    });
    if (onNotification) {
      onNotification(fallbackSummary, 'error');
    }
  };

  // Perform email send via /api/backup/email with instant client .json download + share fallback
  const executeSendBackupEmail = async () => {
    if (isSending || isConnecting) return;
    setShowConfirmSendDialog(false);
    setShowPopupFallbackActions(false);
    setNeedsAuthRefresh(false);

    const targetRecipient =
      trimmedRecipient ||
      asCleanString(settings.recipientEmail) ||
      asCleanString(confirmedBackupEmail) ||
      asCleanString(accountEmail);

    if (!targetRecipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetRecipient)) {
      setIsEditingRecipient(true);
      showNoticeBanner({
        type: 'error',
        message: 'Please enter a valid recipient email address (e.g. name@gmail.com) before sending.',
      });
      return;
    }

    setIsSending(true);
    showNoticeBanner({
      type: 'info',
      message: `Sending backup (.json + .csv) to ${targetRecipient}...`,
    });

    try {
      const payload = compileBackupPayload();
      const compactJson = JSON.stringify(payload);
      const jsonString =
        compactJson.length > 2 * 1024 * 1024 ? compactJson : JSON.stringify(payload, null, 2);
      const csvPayload = buildCompleteStoreBackupPayload({
        storeName: storeName || 'Rofani POS',
        accountEmail: targetRecipient || accountEmail || '',
        products: payload.collections.products,
        categories: [],
        transactions: payload.collections.transactions,
        customers: payload.collections.customers,
        suppliers: payload.collections.suppliers,
        expenses: payload.collections.expenses,
        attendanceRecords: [],
        allUsers: Array.isArray(allUsers) ? allUsers : [],
      });
      const csvString = buildHumanReadableStoreSummaryCSV(csvPayload);

      const dateStr = getLocalBackupDateString();
      const fileName = getStoreBackupFileName(storeName || 'Rofani_POS', 'json', 'RofaniPOS_Backup');
      const csvFileName = getStoreBackupFileName(storeName || 'Rofani_POS', 'csv', 'RofaniPOS_Summary');
      const subject = `ROFANI POS Daily Backup • ${dateStr} (${payload.summary.totalProducts} Items)`;
      const htmlBody = generateEmailHtml(payload);

      const fileSizeKB = Math.max(
        1,
        Math.round((new Blob([jsonString]).size + new Blob([csvString]).size) / 1024)
      );
      const existingHistory = Array.isArray(settings.history) ? settings.history : [];
      const activeToken = accessToken || getGmailAccessToken() || '';

      let serverSuccess = false;
      let serverSentAt = '';
      let serverMessageId = '';
      let serverProvider = 'server';
      let directFailureReason = '';
      let authExpired = false;

      try {
        const res = await fetch('/api/backup/email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          },
          body: JSON.stringify({
            recipientEmail: targetRecipient,
            subject,
            htmlContent: htmlBody,
            backupFileName: fileName,
            backupJsonString: jsonString,
            backupCsvFileName: csvFileName,
            backupCsvString: csvString,
            storeId: storeId || undefined,
            storeName: storeName || 'Rofani POS',
            summary: payload.summary,
            ...(activeToken ? { accessToken: activeToken } : {}),
          }),
          signal: AbortSignal.timeout(15000),
        });

        const data: any = await res.json().catch(() => null);
        if (res.ok && (data?.ok || data?.success)) {
          serverSuccess = true;
          serverSentAt = typeof data?.sentAt === 'string' ? data.sentAt : '';
          serverMessageId = String(data.messageId || '');
          serverProvider = String(data.provider || 'email');
        } else {
          authExpired = Boolean(data?.isAuthExpired);
          if (res.status === 404) {
            directFailureReason = 'Email endpoint (/api/backup/email) is not available on this host.';
          } else if (res.status === 503 && data?.configured === false) {
            directFailureReason =
              data?.error || 'Server email relay is not configured and Gmail is not connected.';
          } else {
            directFailureReason =
              data?.error || `Server email request failed (HTTP ${res.status}).`;
          }
        }
      } catch (fetchErr: any) {
        directFailureReason =
          fetchErr?.name === 'TimeoutError'
            ? 'Server email request timed out.'
            : fetchErr?.message || 'Could not reach /api/backup/email.';
      }

      if (authExpired) {
        setAccessToken(null);
        clearGmailAccessToken();
        setNeedsAuthRefresh(true);
      }

      // If /api/backup/email wasn't available (404) or failed cleanly while user has an active client Gmail token,
      // try direct Gmail REST API once before falling back to local download + share.
      if (!serverSuccess && activeToken && !authExpired) {
        const gmailRes = await sendBackupEmailViaGmail({
          accessToken: activeToken,
          recipientEmail: targetRecipient,
          subject,
          htmlContent: htmlBody,
          backupFileName: fileName,
          backupJsonString: jsonString,
          backupCsvFileName: csvFileName,
          backupCsvString: csvString,
        });
        if (gmailRes.success) {
          serverSuccess = true;
          serverMessageId = String(gmailRes.messageId || '');
          serverProvider = 'gmail';
        } else {
          if (gmailRes.isAuthExpired) {
            setAccessToken(null);
            clearGmailAccessToken();
            setNeedsAuthRefresh(true);
          }
          directFailureReason = gmailRes.error || directFailureReason || 'Gmail delivery failed.';
        }
      }

      if (serverSuccess) {
        const sentIso = serverSentAt || new Date().toISOString();
        const providerLabel = serverProvider === 'gmail' ? 'Gmail' : 'Server Email';
        const newHistoryEntry = {
          id: `hist_${Date.now()}`,
          timestamp: sentIso,
          recipient: targetRecipient,
          productsCount: payload.summary.totalProducts,
          transactionsCount: payload.summary.totalTransactions,
          fileSizeKB,
          status: 'success' as const,
          message: `Delivered via ${providerLabel} (ID: ${serverMessageId.slice(0, 8) || 'verified'})`,
        };

        const updatedSettings = saveBackupSettings({
          recipientEmail: targetRecipient,
          recipientEmailConfirmed: true,
          lastSentDate: dateStr,
          lastAutoAttemptDate: dateStr,
          lastSentStatus: 'success',
          lastSentMessage: `Successfully emailed to ${targetRecipient}`,
          history: [newHistoryEntry, ...existingHistory.slice(0, 9)],
        });

        safeSetJSON('rofani_pos_backup_email', targetRecipient);
        setSettings(updatedSettings);
        setIsEditingRecipient(false);
        setNeedsAuthRefresh(false);
        setShowPopupFallbackActions(false);
        if (onConfirmBackupEmail) {
          Promise.resolve(onConfirmBackupEmail(targetRecipient, updatedSettings.enabled)).catch(() => {});
        }
        emitBackupEmailSentEvent({
          timestamp: sentIso,
          dateKey: dateStr,
          recipientEmail: targetRecipient,
        });
        recordLastBackupMeta({
          timestamp: sentIso,
          method: 'gmail_api',
          fileName,
          recipientEmail: targetRecipient,
          productsCount: payload.summary.totalProducts,
          categoriesCount: 0,
          salesCount: payload.summary.totalTransactions,
          customersCount: Array.isArray(customers) ? customers.length : 0,
          storeName,
        });
        playBackupSuccessSound();
        showNoticeBanner({
          type: 'success',
          message: `✨ Backup (.json + .csv) sent to ${targetRecipient} via ${providerLabel}! (${fileSizeKB} KB)`,
        });
        if (onNotification) {
          onNotification(`Daily backup email successfully sent to ${targetRecipient}!`, 'success');
        }
        return;
      }

      await triggerInstantDownloadAndShareFallback({
        targetRecipient,
        jsonString,
        fileName,
        csvPayload,
        productsCount: payload.summary.totalProducts,
        transactionsCount: payload.summary.totalTransactions,
        fileSizeKB,
        failureReason: directFailureReason || 'Direct email could not be sent.',
      });
    } catch (err: any) {
      console.error('Error sending backup email:', err);
      const fallbackMsg =
        err?.message || 'An unexpected error occurred while preparing or sending your backup email.';
      const existingHistory = Array.isArray(settings.history) ? settings.history : [];
      const errHistoryEntry = {
        id: `hist_${Date.now()}`,
        timestamp: new Date().toISOString(),
        recipient: targetRecipient,
        productsCount: Array.isArray(products) ? products.length : 0,
        transactionsCount: Array.isArray(transactions) ? transactions.length : 0,
        fileSizeKB: 1,
        status: 'failed' as const,
        message: fallbackMsg,
      };
      const updated = saveBackupSettings({
        lastSentStatus: 'failed',
        lastSentMessage: fallbackMsg,
        history: [errHistoryEntry, ...existingHistory.slice(0, 9)],
      });
      setSettings(updated);
      setShowPopupFallbackActions(true);
      showNoticeBanner({
        type: 'error',
        message: fallbackMsg,
      });
      if (onNotification) {
        onNotification(fallbackMsg, 'error');
      }
    } finally {
      setIsSending(false);
    }
  };

  // Direct local JSON download fallback
  const handleDownloadBackupLocally = () =>
    runLockedAction('backup-json', () => {
      const payload = compileBackupPayload();
      const jsonStr = JSON.stringify(payload, null, 2);
      const fileName = getStoreBackupFileName(storeName || 'Rofani_POS', 'json', 'RofaniPOS_Backup');
      downloadBlobFile(jsonStr, fileName, 'application/json');

      recordLastBackupMeta({
        timestamp: new Date().toISOString(),
        method: 'local_download',
        fileName,
        productsCount: products.length,
        categoriesCount: 0,
        salesCount: transactions.length,
        customersCount: customers.length,
        storeName,
      });
      playBackupSuccessSound();
      setSendNotice({
        type: 'success',
        message: '✅ Backup saved to your Downloads folder!',
      });
    });

  const historyItems = Array.isArray(settings.history) ? settings.history : [];

  return (
    <ErrorBoundary resetKey={isOpen ? 'open' : 'closed'} fallbackTitle="Email Backup Modal Recovered">
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-sky-950/80 via-slate-900 to-indigo-950/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <span>Daily Automatic Email Backup</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Google Workspace
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Scheduled daily database snapshots sent to your email with attached JSON & CSV
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div ref={scrollBodyRef} className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Notification Banner */}
          {sendNotice && (
            <div
              className={`p-3 rounded-xl border flex flex-col gap-2 text-xs font-semibold ${
                sendNotice.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                  : sendNotice.type === 'error'
                  ? 'bg-rose-950/60 border-rose-800 text-rose-300'
                  : 'bg-sky-950/60 border-sky-800 text-sky-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {sendNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="flex-1">{sendNotice.message}</span>
              </div>
              {(showPopupFallbackActions || needsAuthRefresh) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {needsAuthRefresh && (
                    <button
                      type="button"
                      onClick={() => handleConnectGmail(false, true)}
                      disabled={isConnecting || isSending}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isConnecting ? 'animate-spin' : ''}`} />
                      <span>Refresh Gmail Auth</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleFallbackEmailAppShare}
                    disabled={isSending}
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Share / Send via Gmail App</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBackupLocally}
                    disabled={isExportBusy}
                    aria-busy={isActionActive('backup-json')}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
                  >
                    {isActionActive('backup-json') ? (
                      <DownProgressLabel text="JSON..." />
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Download .JSON Backup</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Unauthorized Domain Resolution Card */}
          {unauthorizedDomainInfo && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-3.5 animate-in fade-in">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 shrink-0 border border-amber-500/30">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-extrabold text-sm text-amber-100 flex items-center gap-2">
                    <span>Authorize Vercel Domain in Firebase</span>
                    <span className="text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 border border-amber-500/40">
                      1-Minute Fix
                    </span>
                  </h4>
                  <p className="text-xs text-amber-200/90 leading-relaxed">
                    Google & Firebase require your Vercel deployment address to be added to your Firebase project's <strong>Authorized domains</strong> list before Google sign-in can run on Chrome.
                  </p>
                </div>
              </div>

              <div className="bg-slate-950/90 rounded-xl p-3.5 border border-slate-800 space-y-3 text-xs text-slate-300">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-slate-400 font-medium">Domain to add:</span>
                  <div className="flex items-center gap-2">
                    <code className="px-2.5 py-1 rounded-lg bg-slate-900 text-sky-400 font-mono text-xs border border-slate-700 font-bold">
                      vercel.app
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText('vercel.app');
                        setCopiedDomain(true);
                        setTimeout(() => setCopiedDomain(false), 2000);
                      }}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition border border-slate-700"
                    >
                      {copiedDomain ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                      {copiedDomain ? 'Copied vercel.app!' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-800/80 space-y-2 text-[11px] text-slate-400">
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold shrink-0 text-[10px]">1</span>
                    <span>Click the <strong>Open Firebase Auth Settings</strong> button below to open your project settings.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold shrink-0 text-[10px]">2</span>
                    <span>Scroll down to the <strong>Authorized domains</strong> section and click <strong>Add domain</strong>.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold shrink-0 text-[10px]">3</span>
                    <span>Paste <strong className="text-white">vercel.app</strong> (or <em>{unauthorizedDomainInfo.hostname}</em>) and click <strong>Save</strong>.</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <a
                  href={unauthorizedDomainInfo.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-2 transition shadow-sm cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open Firebase Auth Settings
                </a>
                <button
                  type="button"
                  onClick={() => {
                    handleConnectGmail();
                  }}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-200 font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer border border-slate-700"
                >
                  <RefreshCw className="w-4 h-4" />
                  Try Authorizing Again
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackupLocally}
                  className="px-3 py-2.5 bg-sky-950 hover:bg-sky-900 text-sky-300 font-medium text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer border border-sky-800/60 ml-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Backup JSON Now
                </button>
              </div>
            </div>
          )}

          {/* Section 1: Google Account / Gmail Connection */}
          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                Gmail Authorization Status
              </span>
              {accessToken ? (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold flex items-center gap-1">
                  ● Connected to Gmail
                </span>
              ) : settings.enabled && isCurrentRecipientConfirmed ? (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 font-bold flex items-center gap-1">
                  ● Auto-Backup Active{settings.lastQueuedDate === getLocalBackupDateString() ? ' • Queued Today' : ''}
                </span>
              ) : (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-bold">
                  Setup Email / Gmail
                </span>
              )}
            </div>

            {accessToken ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-900 rounded-xl border border-slate-800/80">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>{googleUser?.displayName || 'Google Account Authorized'}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {googleUser?.email || connectedGmailEmail || settings.recipientEmail}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleConnectGmail(false, true)}
                    disabled={isConnecting}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isConnecting ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConnectGmail(true)}
                    disabled={isConnecting}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold rounded-lg border border-slate-700 transition cursor-pointer"
                  >
                    Switch Account
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="px-2.5 py-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-semibold rounded-lg border border-rose-800/60 transition flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  {settings.enabled && isCurrentRecipientConfirmed
                    ? `Daily snapshots run silently in the background for ${trimmedRecipient}${
                        settings.lastQueuedDate === getLocalBackupDateString()
                          ? ` (today's snapshot queued safely).`
                          : '.'
                      } Connect Gmail anytime for direct background email delivery.`
                    : 'Connect your Google account with permission to send daily store backup emails to your inbox.'}
                </p>
                <button
                  type="button"
                  onClick={() => handleConnectGmail(false)}
                  disabled={isConnecting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-extrabold shadow-md transition cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>{isConnecting ? 'Connecting Gmail...' : 'Connect Gmail for Direct Delivery'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Section 2: Recipient & Schedule Configuration */}
          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Settings className="w-4 h-4 text-sky-400" />
              Backup Schedule & Destination
            </span>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold text-slate-400">
                    Recipient Email Address
                  </label>
                  {isCurrentRecipientConfirmed && !isEditingRecipient && (
                    <span className="text-[11px] font-semibold text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmed &amp; Remembered
                    </span>
                  )}
                </div>

                {isCurrentRecipientConfirmed && !isEditingRecipient ? (
                  <div className="flex items-center justify-between gap-2 bg-slate-900 border border-emerald-500/35 rounded-xl px-3.5 py-2.5">
                    <span className="text-xs text-white font-mono font-semibold truncate">
                      {trimmedRecipient}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEditingRecipient(true)}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-bold rounded-lg border border-slate-700 transition shrink-0 cursor-pointer"
                    >
                      Change Email
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={recipientInput}
                        onChange={(e) => setRecipientInput(e.target.value)}
                        placeholder="e.g. NivaJuma@gmail.com"
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500 font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleSaveAndConfirmRecipientEmail}
                        className="px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl transition cursor-pointer whitespace-nowrap"
                      >
                        Save &amp; Confirm
                      </button>
                      {knownConfirmedEmail && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecipientInput(knownConfirmedEmail);
                            setIsEditingRecipient(false);
                          }}
                          className="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Confirm once to remember this address for 1-tap backups without re-asking.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white">Daily Automatic Backup</div>
                    <div className="text-[10px] text-slate-400">Send every evening automatically</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.enabled}
                      onChange={(e) => handleSaveSettings({ enabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-500"></div>
                  </label>
                </div>

                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-sky-400" />
                      <span>Backup Time</span>
                    </div>
                    <div className="text-[10px] text-slate-400">Daily store closing hour</div>
                  </div>
                  <select
                    value={settings.scheduledHour}
                    onChange={(e) => handleSaveSettings({ scheduledHour: parseInt(e.target.value, 10) })}
                    className="bg-slate-950 border border-slate-700 text-slate-200 text-xs font-mono font-bold rounded-lg px-2 py-1 cursor-pointer"
                  >
                    <option value={17}>17:00 (5:00 PM)</option>
                    <option value={18}>18:00 (6:00 PM)</option>
                    <option value={19}>19:00 (7:00 PM - Store Closing)</option>
                    <option value={20}>20:00 (8:00 PM)</option>
                    <option value={21}>21:00 (9:00 PM)</option>
                    <option value={22}>22:00 (10:00 PM)</option>
                    <option value={23}>23:00 (11:00 PM)</option>
                    <option value={0}>00:00 (Midnight)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Live Database Snapshot Preview */}
          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-400" />
              Attached Backup Contents
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold text-slate-400">Products</div>
                <div className="text-base font-extrabold text-sky-400 font-mono mt-0.5">
                  {products.length}
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold text-slate-400">Sales Records</div>
                <div className="text-base font-extrabold text-emerald-400 font-mono mt-0.5">
                  {transactions.length}
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold text-slate-400">Customers</div>
                <div className="text-base font-extrabold text-purple-400 font-mono mt-0.5">
                  {customers.length}
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                <div className="text-[10px] font-bold text-slate-400">Suppliers</div>
                <div className="text-base font-extrabold text-amber-400 font-mono mt-0.5">
                  {suppliers.length}
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Backup Delivery History */}
          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <History className="w-4 h-4 text-sky-400" />
                Recent Delivery Logs
              </span>
              {settings.lastSentDate && (
                <span className="text-[10px] text-slate-400 font-mono">
                  Last Backup: {settings.lastSentDate}
                </span>
              )}
            </div>

            {historyItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center italic">
                No email backups delivered yet. Click "Send Backup Email Now" below to run your first backup!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {historyItems.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800/80 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            log.status === 'success' ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span className="font-mono text-slate-300 text-[11px] shrink-0">
                          {new Date(log.timestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-slate-400 text-[11px] truncate max-w-[150px]">
                          → {log.recipient}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-mono text-slate-400">
                          {log.fileSizeKB} KB
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            log.status === 'success'
                              ? 'bg-emerald-950 text-emerald-300'
                              : 'bg-rose-950 text-rose-300'
                          }`}
                        >
                          {log.status === 'success' ? 'Sent ✓' : 'Fallback'}
                        </span>
                      </div>
                    </div>
                    {log.message && (
                      <p className="text-[10px] text-slate-400 leading-snug pl-4 break-words">
                        {log.message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Inline Status Strip Above Sticky Footer (Always visible on mobile without scrolling) */}
        {sendNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`px-5 py-2 border-t text-[11px] font-semibold flex items-center gap-2 ${
              sendNotice.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-700/60 text-emerald-200'
                : sendNotice.type === 'error'
                ? 'bg-amber-950/80 border-amber-700/60 text-amber-200'
                : 'bg-sky-950/80 border-sky-700/60 text-sky-200'
            }`}
          >
            {sendNotice.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="line-clamp-2 flex-1">{sendNotice.message}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              data-feedback="backup"
              onClick={handleDownloadBackupLocally}
              disabled={isExportBusy}
              aria-busy={isActionActive('backup-json')}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-xs font-extrabold rounded-xl border border-emerald-400/70 shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed active:scale-95"
            >
              {isActionActive('backup-json') ? (
                <DownProgressLabel text="JSON..." />
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-amber-200" />
                  <span>Download .JSON</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-feedback="backup"
              onClick={handleFallbackEmailAppShare}
              disabled={isSending}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-sky-300 text-xs font-bold rounded-xl border border-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              title="Share .JSON + .CSV via device Share Sheet or open in your Gmail / Email app"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Share / Send via Gmail App</span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-slate-400 hover:text-white text-xs font-bold transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              data-feedback="backup"
              onClick={executeSendBackupEmail}
              disabled={isSending || isConnecting}
              aria-busy={isSending}
              className="flex-1 sm:flex-initial px-5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl border border-sky-300/60 ring-2 ring-sky-400/35 shadow-lg shadow-sky-600/30 transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              <Send className={`w-3.5 h-3.5 ${isSending ? 'animate-pulse' : ''}`} />
              <span>{isSending ? 'Sending...' : 'Send Backup Email Now'}</span>
            </button>
          </div>
        </div>

        {/* Explicit Confirmation Dialog (when triggered) */}
        {showConfirmSendDialog && (
          <div className="fixed inset-0 z-[130] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-sky-500/50 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-sky-500/20 text-sky-400 rounded-xl">
                  <Mail className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Confirm Email Backup Send</h4>
                  <p className="text-xs text-slate-400">Backup Dispatch</p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Send the complete store backup email to <b>{recipientInput.trim() || settings.recipientEmail || accountEmail}</b>?
              </p>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-400 space-y-1 font-mono">
                <div>• Products Included: <b>{products.length}</b></div>
                <div>• Sales Transactions: <b>{transactions.length}</b></div>
                <div>• JSON: <code>{getStoreBackupFileName(storeName || 'Rofani_POS', 'json', 'RofaniPOS_Backup')}</code></div>
                <div>• CSV: <code>{getStoreBackupFileName(storeName || 'Rofani_POS', 'csv', 'RofaniPOS_Summary')}</code></div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => setShowConfirmSendDialog(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSending}
                  onClick={executeSendBackupEmail}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-black rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSending ? 'Sending...' : 'Confirm & Send Email'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </ErrorBoundary>
  );
};
