import { auth } from './firebase';
import { resolveTenantStorageKey, readTenantStorageRaw } from '../utils/tenantScope';
import { formatMoney } from '../utils/currency';
import {
  buildCompleteStoreBackupPayload,
  buildHumanReadableStoreSummaryCSV,
  getLocalBackupDateString,
  getStoreBackupFileName,
} from '../utils/storeBackup';

export const BACKUP_EMAIL_SENT_EVENT = 'rofani:backup-email-sent';

export function emitBackupEmailSentEvent(detail: {
  timestamp: string;
  dateKey: string;
  recipientEmail: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(BACKUP_EMAIL_SENT_EVENT, { detail }));
  } catch {
    // Ignore restricted environments
  }
}

export interface BackupSettings {
  enabled: boolean;
  recipientEmail: string;
  recipientEmailConfirmed?: boolean;
  scheduledHour: number; // 0-23, default 21 (9:00 PM EAT)
  scheduledMinute: number;
  lastSentDate: string | null;
  lastSentStatus: 'success' | 'failed' | null;
  lastSentMessage: string | null;
  lastQueuedDate?: string | null;
  lastQueuedTimestamp?: string | null;
  lastAutoAttemptDate?: string | null;
  dismissedBackupBannerDate?: string | null;
  history: Array<{
    id: string;
    timestamp: string;
    recipient: string;
    productsCount: number;
    transactionsCount: number;
    fileSizeKB: number;
    status: 'success' | 'failed';
    message: string;
  }>;
}

const DEFAULT_SETTINGS: BackupSettings = {
  enabled: true,
  recipientEmail: '',
  recipientEmailConfirmed: false,
  scheduledHour: 21,
  scheduledMinute: 0,
  lastSentDate: null,
  lastSentStatus: null,
  lastSentMessage: null,
  lastQueuedDate: null,
  lastQueuedTimestamp: null,
  lastAutoAttemptDate: null,
  dismissedBackupBannerDate: null,
  history: [],
};

const STORAGE_KEY = 'rofani_daily_email_backup_settings';
const BACKUP_EMAIL_KEY = 'rofani_pos_backup_email';
const DISMISSED_BANNER_DATE_KEY = 'rofani_pos_dismissed_backup_banner_date';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const readStoredBackupEmail = (): string => {
  try {
    const raw = readTenantStorageRaw(BACKUP_EMAIL_KEY);
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'string' ? parsed.trim() : '';
    } catch {
      return raw.trim();
    }
  } catch {
    return '';
  }
};

const readStoredDismissedBannerDate = (): string | null => {
  try {
    const raw = readTenantStorageRaw(DISMISSED_BANNER_DATE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.trim())) {
        return parsed.trim();
      }
      return null;
    } catch {
      return /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) ? raw.trim() : null;
    }
  } catch {
    return null;
  }
};

function normalizeBackupSettings(
  rawObj: any,
  fallbackEmail: string,
  storedEmail = '',
  storedDismissedDate: string | null = null
): BackupSettings {
  const safeObj = rawObj && typeof rawObj === 'object' ? rawObj : {};
  const rawRecipient =
    typeof safeObj.recipientEmail === 'string' ? safeObj.recipientEmail.trim() : '';
  const cleanStoredEmail = (storedEmail || '').trim();
  const cleanFallback = (fallbackEmail || '').trim();

  const recipientEmail = rawRecipient || cleanStoredEmail || cleanFallback || '';
  const hasValidRecipient = EMAIL_REGEX.test(recipientEmail);
  const enabled = typeof safeObj.enabled === 'boolean' ? safeObj.enabled : DEFAULT_SETTINGS.enabled;

  // Once a valid backup email is saved or Email Auto Backup is ON with a configured email,
  // treat that email as confirmed/trusted unless explicitly cleared/edited.
  const isConfirmed = Boolean(
    hasValidRecipient &&
      (safeObj.recipientEmailConfirmed === true ||
        Boolean(cleanStoredEmail) ||
        (enabled && Boolean(rawRecipient)))
  );

  const scheduledHour =
    typeof safeObj.scheduledHour === 'number' &&
    Number.isFinite(safeObj.scheduledHour) &&
    safeObj.scheduledHour >= 0 &&
    safeObj.scheduledHour <= 23
      ? safeObj.scheduledHour
      : DEFAULT_SETTINGS.scheduledHour;
  const scheduledMinute =
    typeof safeObj.scheduledMinute === 'number' && Number.isFinite(safeObj.scheduledMinute)
      ? safeObj.scheduledMinute
      : DEFAULT_SETTINGS.scheduledMinute;

  const rawDismissedDate =
    typeof safeObj.dismissedBackupBannerDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(safeObj.dismissedBackupBannerDate.trim())
      ? safeObj.dismissedBackupBannerDate.trim()
      : null;

  return {
    enabled,
    recipientEmail,
    recipientEmailConfirmed: isConfirmed,
    scheduledHour,
    scheduledMinute,
    lastSentDate: typeof safeObj.lastSentDate === 'string' ? safeObj.lastSentDate : null,
    lastSentStatus:
      safeObj.lastSentStatus === 'success' || safeObj.lastSentStatus === 'failed'
        ? safeObj.lastSentStatus
        : null,
    lastSentMessage: typeof safeObj.lastSentMessage === 'string' ? safeObj.lastSentMessage : null,
    lastQueuedDate: typeof safeObj.lastQueuedDate === 'string' ? safeObj.lastQueuedDate : null,
    lastQueuedTimestamp:
      typeof safeObj.lastQueuedTimestamp === 'string' ? safeObj.lastQueuedTimestamp : null,
    lastAutoAttemptDate:
      typeof safeObj.lastAutoAttemptDate === 'string' ? safeObj.lastAutoAttemptDate : null,
    dismissedBackupBannerDate: rawDismissedDate || storedDismissedDate || null,
    history: Array.isArray(safeObj.history)
      ? safeObj.history.filter((item: any) => item && typeof item === 'object')
      : [],
  };
}

export const getBackupSettings = (): BackupSettings => {
  const fallbackEmail = (auth.currentUser?.email || '').trim();
  const storedEmail = readStoredBackupEmail();
  const storedDismissedDate = readStoredDismissedBannerDate();
  try {
    const raw = readTenantStorageRaw(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return normalizeBackupSettings(parsed, fallbackEmail, storedEmail, storedDismissedDate);
    }
  } catch (_) {}
  return normalizeBackupSettings(null, fallbackEmail, storedEmail, storedDismissedDate);
};

export const saveBackupSettings = (settings: Partial<BackupSettings>): BackupSettings => {
  const current = getBackupSettings();
  const merged = { ...current, ...settings };
  const candidateEmail =
    typeof merged.recipientEmail === 'string' ? merged.recipientEmail.trim() : '';
  if (
    EMAIL_REGEX.test(candidateEmail) &&
    settings.recipientEmailConfirmed !== false &&
    (merged.enabled || Boolean(settings.recipientEmail) || settings.recipientEmailConfirmed === true)
  ) {
    merged.recipientEmailConfirmed = true;
  }

  const storedEmail =
    merged.recipientEmailConfirmed && EMAIL_REGEX.test(candidateEmail)
      ? candidateEmail
      : readStoredBackupEmail();
  const updated = normalizeBackupSettings(
    merged,
    current.recipientEmail,
    storedEmail,
    merged.dismissedBackupBannerDate || readStoredDismissedBannerDate()
  );

  try {
    const resolvedKey = resolveTenantStorageKey(STORAGE_KEY);
    localStorage.setItem(resolvedKey, JSON.stringify(updated));
    if (updated.recipientEmailConfirmed && EMAIL_REGEX.test(updated.recipientEmail)) {
      localStorage.setItem(
        resolveTenantStorageKey(BACKUP_EMAIL_KEY),
        JSON.stringify(updated.recipientEmail)
      );
    }
    if (updated.dismissedBackupBannerDate) {
      localStorage.setItem(
        resolveTenantStorageKey(DISMISSED_BANNER_DATE_KEY),
        JSON.stringify(updated.dismissedBackupBannerDate)
      );
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rofani:backup-settings-updated', { detail: updated }));
    }
  } catch (_) {}
  return updated;
};

export const isBackupBannerDismissedForDate = (dateStr: string): boolean => {
  if (!dateStr) return false;
  const settings = getBackupSettings();
  const storedDate = readStoredDismissedBannerDate();
  return settings.dismissedBackupBannerDate === dateStr || storedDate === dateStr;
};

export const dismissBackupBannerForDate = (dateStr: string): BackupSettings => {
  try {
    localStorage.setItem(
      resolveTenantStorageKey(DISMISSED_BANNER_DATE_KEY),
      JSON.stringify(dateStr)
    );
  } catch {}
  return saveBackupSettings({ dismissedBackupBannerDate: dateStr });
};

/**
 * Strips heavy inline base64 data:image blobs before email serialization so mobile/browser
 * memory never spikes and attachments stay compact.
 */
export const sanitizeProductsForEmailBackup = (products: any[]): any[] => {
  if (!Array.isArray(products)) return [];
  return products
    .filter((p) => p && typeof p === 'object')
    .map((p) => {
      const img = typeof p.imageUrl === 'string' ? p.imageUrl : '';
      const isHeavyInlineImage = img.startsWith('data:') || img.length > 2000;
      if (!isHeavyInlineImage) return p;
      return {
        ...p,
        imageUrl: '',
        hasLocalPhoto: true,
      };
    });
};

export interface BuildBackupParams {
  recipientEmail: string;
  products: any[];
  transactions: any[];
  customers: any[];
  suppliers: any[];
  expenses: any[];
  cashTransactions?: any[];
  allUsers?: any[];
  storeName?: string;
  storeId?: string;
}

/**
 * Compiles the full store backup (.json + .csv + summary HTML) and sends it directly
 * through the server mailer endpoint (/api/backup/email) without any Gmail OAuth popup or redirect.
 */
export const buildAndDispatchStoreBackup = async ({
  recipientEmail,
  products,
  transactions,
  customers,
  suppliers,
  expenses,
  cashTransactions = [],
  allUsers = [],
  storeName = 'Rofani POS',
  storeId,
}: BuildBackupParams): Promise<{
  success: boolean;
  configured?: boolean;
  provider?: string;
  sentAt?: string;
  messageId?: string;
  fileSizeKB?: number;
  error?: string;
}> => {
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        error: 'Device is offline. Retry once connected or save a local .json backup.',
      };
    }

    const safeProducts = sanitizeProductsForEmailBackup(products);
    const safeTransactions = Array.isArray(transactions) ? transactions.filter(Boolean) : [];
    const safeCustomers = Array.isArray(customers) ? customers.filter(Boolean) : [];
    const safeSuppliers = Array.isArray(suppliers) ? suppliers.filter(Boolean) : [];
    const safeExpenses = Array.isArray(expenses) ? expenses.filter(Boolean) : [];
    const safeCashTransactions = Array.isArray(cashTransactions) ? cashTransactions.filter(Boolean) : [];
    const safeUsers = Array.isArray(allUsers) ? allUsers.filter(Boolean) : [];

    const now = new Date();
    const todayStr = getLocalBackupDateString(now);
    const friendlyDate = now.toLocaleDateString('en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const inventoryValue = safeProducts.reduce(
      (sum, p) => sum + (Number(p?.sellingPrice) || 0) * (Number(p?.stockQuantity) || 0),
      0
    );
    const grossSales = safeTransactions.reduce(
      (sum, t) => sum + (Number(t?.grandTotal) || 0),
      0
    );

    const payload = {
      app: 'Rofani POS',
      version: '2.5.0',
      exportType: 'daily_email_auto_backup',
      databaseId: 'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014',
      storeId: storeId || undefined,
      storeName,
      exportedAt: now.toISOString(),
      summary: {
        totalProducts: safeProducts.length,
        totalTransactions: safeTransactions.length,
        totalCustomers: safeCustomers.length,
        totalSuppliers: safeSuppliers.length,
        totalExpenses: safeExpenses.length,
        totalCashTransactions: safeCashTransactions.length,
        totalEmployees: safeUsers.length,
        totalInventoryValueKSh: inventoryValue,
        totalGrossSalesKSh: grossSales,
      },
      collections: {
        products: safeProducts,
        transactions: safeTransactions,
        customers: safeCustomers,
        suppliers: safeSuppliers,
        expenses: safeExpenses,
        cashTransactions: safeCashTransactions,
        employees: safeUsers.map((u: any) => ({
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

    const compactJson = JSON.stringify(payload);
    const jsonString =
      compactJson.length > 2 * 1024 * 1024 ? compactJson : JSON.stringify(payload, null, 2);

    const csvPayload = buildCompleteStoreBackupPayload({
      storeId,
      storeName,
      accountEmail: recipientEmail,
      products: safeProducts,
      categories: [],
      transactions: safeTransactions,
      customers: safeCustomers,
      suppliers: safeSuppliers,
      expenses: safeExpenses,
      attendanceRecords: [],
      allUsers: safeUsers,
    });
    const csvString = buildHumanReadableStoreSummaryCSV(csvPayload);

    const totalSizeKB = Math.max(
      1,
      Math.round((new Blob([jsonString]).size + new Blob([csvString]).size) / 1024)
    );
    const fileName = getStoreBackupFileName(storeName || 'Rofani_POS', 'json', 'RofaniPOS_Backup');
    const csvFileName = getStoreBackupFileName(storeName || 'Rofani_POS', 'csv', 'RofaniPOS_Summary');
    const subject = `ROFANI POS Daily Backup • ${todayStr} (${safeProducts.length} Items)`;

    const htmlBody = `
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
            <span class="badge">Daily Automated Backup • 21:00 EAT</span>
            <h1 class="title">${storeName}</h1>
            <p class="subtitle">Official Daily Store Database Snapshot • ${friendlyDate}</p>
          </div>
          <p style="font-size: 14px; line-height: 1.5; color: #e2e8f0;">
            Hello Store Owner,
            <br><br>
            Your daily store data backup for <b>${friendlyDate}</b> has been compiled and is securely attached to this email as verified <b>.json</b> and <b>.csv</b> backup files.
          </p>
          <div class="stats-grid">
            <div class="stat-box">
              <div class="stat-label">Active Catalog Items</div>
              <div class="stat-value">${safeProducts.length.toLocaleString()} Items</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Total Transactions</div>
              <div class="stat-value">${safeTransactions.length.toLocaleString()} Sales</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Stock Valuation</div>
              <div class="stat-value">${formatMoney(inventoryValue)}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Cumulative Sales</div>
              <div class="stat-value">${formatMoney(grossSales)}</div>
            </div>
          </div>
          <div style="background-color: #022c22; border: 1px solid #059669; border-radius: 10px; padding: 14px; margin-top: 16px;">
            <div style="font-size: 12px; font-weight: bold; color: #34d399;">✓ Backup Files Attached (${totalSizeKB} KB):</div>
            <div style="font-size: 11px; color: #a7f3d0; margin-top: 4px;">
              • <code>${fileName}</code> (Full Restore Snapshot)<br>
              • <code>${csvFileName}</code> (Spreadsheet Inventory &amp; Sales Report)
            </div>
          </div>
          <div class="footer">
            ${storeName} POS System • Automated Server Backup Service
            <br>Keep this email for your financial and inventory auditing records.
          </div>
        </div>
      </body>
      </html>
    `;

    const res = await fetch('/api/backup/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientEmail: recipientEmail.trim(),
        subject,
        htmlContent: htmlBody,
        backupFileName: fileName,
        backupJsonString: jsonString,
        backupCsvFileName: csvFileName,
        backupCsvString: csvString,
        storeId: storeId || undefined,
        storeName,
        summary: payload.summary,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data: any = await res.json().catch(() => null);
    const existingHistory = Array.isArray(getBackupSettings().history) ? getBackupSettings().history : [];

    if (res.ok && (data?.ok || data?.success)) {
      const sentTimestamp =
        typeof data?.sentAt === 'string' && data.sentAt ? data.sentAt : new Date().toISOString();
      const historyEntry = {
        id: `hist_${Date.now()}`,
        timestamp: sentTimestamp,
        recipient: recipientEmail,
        productsCount: safeProducts.length,
        transactionsCount: safeTransactions.length,
        fileSizeKB: totalSizeKB,
        status: 'success' as const,
        message: `Delivered via Server Email (${String(data?.provider || 'relay')}, ID: ${String(data?.messageId || '').slice(0, 8) || 'verified'})`,
      };
      saveBackupSettings({
        recipientEmail,
        recipientEmailConfirmed: true,
        lastSentDate: todayStr,
        lastAutoAttemptDate: todayStr,
        lastSentStatus: 'success',
        lastSentMessage: `Successfully emailed to ${recipientEmail}`,
        history: [historyEntry, ...existingHistory.slice(0, 19)],
      });
      emitBackupEmailSentEvent({
        timestamp: sentTimestamp,
        dateKey: todayStr,
        recipientEmail,
      });
      return {
        success: true,
        configured: true,
        provider: String(data?.provider || 'server'),
        sentAt: sentTimestamp,
        messageId: String(data?.messageId || ''),
        fileSizeKB: totalSizeKB,
      };
    }

    const errMsg =
      data?.error ||
      (res.status === 503
        ? 'Direct server email relay is not configured yet.'
        : `Server email returned HTTP ${res.status}.`);

    const errEntry = {
      id: `hist_${Date.now()}`,
      timestamp: new Date().toISOString(),
      recipient: recipientEmail,
      productsCount: safeProducts.length,
      transactionsCount: safeTransactions.length,
      fileSizeKB: totalSizeKB,
      status: 'failed' as const,
      message: errMsg,
    };
    saveBackupSettings({
      lastAutoAttemptDate: todayStr,
      lastSentStatus: 'failed',
      lastSentMessage: errMsg,
      history: [errEntry, ...existingHistory.slice(0, 19)],
    });

    return {
      success: false,
      configured: data?.configured,
      error: errMsg,
      fileSizeKB: totalSizeKB,
    };
  } catch (err: any) {
    const errMsg = err?.message || 'Failed to compile or send server backup email.';
    const existingHistory = Array.isArray(getBackupSettings().history) ? getBackupSettings().history : [];
    const todayStr = getLocalBackupDateString();
    saveBackupSettings({
      lastAutoAttemptDate: todayStr,
      lastSentStatus: 'failed',
      lastSentMessage: errMsg,
      history: [
        {
          id: `hist_${Date.now()}`,
          timestamp: new Date().toISOString(),
          recipient: recipientEmail,
          productsCount: Array.isArray(products) ? products.length : 0,
          transactionsCount: Array.isArray(transactions) ? transactions.length : 0,
          fileSizeKB: 1,
          status: 'failed' as const,
          message: errMsg,
        },
        ...existingHistory.slice(0, 19),
      ],
    });
    return {
      success: false,
      error: errMsg,
    };
  }
};
