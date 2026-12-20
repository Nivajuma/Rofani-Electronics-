// Safaricom M-PESA Daraja & Express STK Push Utility
import { safeGetJSON, safeSetJSON } from './safeStorage';
import { addPendingSyncItem } from './offlineSync';
import { getActiveTenantStoreId, OWNER_PRIMARY_STORE_ID } from './tenantScope';

export interface MpesaConfig {
  shortcode: string; // Optional display label for Till or Paybill
  storeNumber?: string; // Optional display label for Store / HO Number
  shortcodeType: 'till' | 'paybill';
  storeDisplayName: string;
  environment: 'sandbox' | 'production';
  mode: 'instant_demo' | 'live_daraja';
  autoSimulatePinDelaySeconds?: number;
}

export interface StkPushRequest {
  phoneNumber: string; // e.g. 0712345678, 254712345678, +254...
  amount: number;
  accountReference?: string; // e.g. Order # or POS-INV
  transactionDesc?: string;
  storeName?: string;
  storeId?: string;
}

export interface StkPushResponse {
  success: boolean;
  checkoutRequestId: string;
  CheckoutRequestID?: string;
  merchantRequestId: string;
  responseCode: string;
  responseDescription: string;
  customerMessage: string;
  formattedPhone: string;
}

export interface StkStatusResponse {
  checkoutRequestId: string;
  CheckoutRequestID?: string;
  paid?: boolean;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'FAILED' | 'TIMEOUT';
  ResultCode?: string;
  ResultDesc?: string;
  MpesaReceiptNumber?: string;
  mpesaReceiptNumber?: string;
  amount?: number;
  phoneNumber?: string;
  transactionDate?: string;
  smsNotification?: string;
  errorMessage?: string;
  message?: string;
  resultDesc?: string;
}

const STORAGE_KEY = 'rofani_pos_mpesa_config';

export const DEFAULT_MPESA_CONFIG: MpesaConfig = {
  shortcode: '',
  storeNumber: '',
  shortcodeType: 'till',
  storeDisplayName: 'Rofani POS',
  environment: 'production',
  mode: 'live_daraja',
  autoSimulatePinDelaySeconds: 4,
};

/**
 * Platform SaaS M-Pesa config used when merchants pay Rofani POS for monthly/annual subscriptions.
 */
export const PLATFORM_SUBSCRIPTION_MPESA_CONFIG: MpesaConfig = {
  ...DEFAULT_MPESA_CONFIG,
  shortcodeType: 'till',
  storeDisplayName: 'Rofani POS',
};

export const loadMpesaConfig = (): MpesaConfig => {
  const activeScope = getActiveTenantStoreId();
  if (activeScope !== OWNER_PRIMARY_STORE_ID) {
    const emptyMerchantDefault: MpesaConfig = {
      shortcode: '',
      storeNumber: '',
      shortcodeType: 'till',
      storeDisplayName: 'MY STORE POS',
      environment: 'production',
      mode: 'live_daraja',
      autoSimulatePinDelaySeconds: 4,
    };
    const saved = safeGetJSON<MpesaConfig>(STORAGE_KEY, emptyMerchantDefault);
    return {
      ...emptyMerchantDefault,
      ...saved,
    };
  }

  const saved = safeGetJSON<MpesaConfig>(STORAGE_KEY, DEFAULT_MPESA_CONFIG);
  return {
    ...DEFAULT_MPESA_CONFIG,
    ...saved,
    shortcode: saved.shortcode || DEFAULT_MPESA_CONFIG.shortcode,
  };
};

export const saveMpesaConfig = (config: MpesaConfig): void => {
  const sanitized: MpesaConfig = {
    shortcode: config.shortcode || '',
    storeNumber: config.storeNumber || '',
    shortcodeType: config.shortcodeType || 'till',
    storeDisplayName: config.storeDisplayName || 'Rofani POS',
    environment: config.environment || 'production',
    mode: config.mode || 'live_daraja',
    autoSimulatePinDelaySeconds: config.autoSimulatePinDelaySeconds ?? 4,
  };
  safeSetJSON(STORAGE_KEY, sanitized);
  const storeId = getActiveTenantStoreId();
  if (storeId && storeId !== '__unauthenticated__') {
    addPendingSyncItem({
      type: 'store_settings',
      storeId,
      description: 'M-Pesa Configuration',
      data: {
        id: 'mpesa_config',
        collection: 'store_settings',
        settingId: 'mpesa_config',
        payload: sanitized,
      },
    });
  }
};

/**
 * Normalizes any Kenyan phone number to standard 254XXXXXXXXX format
 */
export const normalizeKenyanPhone = (rawPhone: string): { normalized: string; isValid: boolean; displayFormatted: string } => {
  if (!rawPhone) {
    return { normalized: '', isValid: false, displayFormatted: '' };
  }

  // Strip all spaces, dashes, parentheses
  let cleaned = rawPhone.trim().replace(/[\s\-\(\)]/g, '');

  if (cleaned.startsWith('+')) {
    cleaned = cleaned.substring(1);
  }

  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.substring(1);
  } else if (cleaned.startsWith('7') || cleaned.startsWith('1')) {
    cleaned = '254' + cleaned;
  }

  // Valid Kenyan phone must be 254 followed by 9 digits (total 12 digits), starting with 2547... or 2541...
  const isValid = /^254(7|1)\d{8}$/.test(cleaned);

  // Format nicely for human display: +254 712 345 678
  let displayFormatted = cleaned;
  if (cleaned.length === 12 && cleaned.startsWith('254')) {
    displayFormatted = `+${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)} ${cleaned.slice(9)}`;
  }

  return {
    normalized: cleaned,
    isValid,
    displayFormatted,
  };
};

/**
 * Generate authentic-looking M-PESA Receipt code (e.g. QHK78M32KL) for demo mode
 */
export const generateMpesaReceiptCode = (): string => {
  const alphanumeric = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const prefixYears = ['Q', 'R', 'S', 'T'];
  const startChar = prefixYears[Math.floor(Math.random() * prefixYears.length)];

  let code = startChar;
  for (let i = 0; i < 9; i++) {
    code += alphanumeric.charAt(Math.floor(Math.random() * alphanumeric.length));
  }
  return code;
};

/**
 * Formats a Safaricom M-PESA confirmation message
 */
export const formatMpesaConfirmationSms = (
  receiptCode: string,
  amount: number,
  storeName: string,
  tillOrPaybill: string
): string => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB'); // DD/MM/YYYY
  const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  return `${receiptCode} Confirmed via Safaricom M-PESA. Ksh ${Number(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} sent to ${storeName.toUpperCase()} ${tillOrPaybill ? `(Till ${tillOrPaybill})` : ''} on ${dateStr} at ${timeStr}.`;
};

/**
 * Send STK Push request to backend or execute simulated prompt
 */
export const requestMpesaStkPush = async (
  request: StkPushRequest,
  config: MpesaConfig = loadMpesaConfig()
): Promise<StkPushResponse> => {
  const { normalized, isValid, displayFormatted } = normalizeKenyanPhone(request.phoneNumber);

  if (!isValid) {
    throw new Error(`Invalid Kenyan phone number (${request.phoneNumber}). Please enter a valid Safaricom/Airtel number like 0712345678 or 0110123456.`);
  }

  const fallbackCheckoutId = `ws_CO_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const fallbackMerchantId = `REQ_${Date.now()}`;

  // Instant Demo / Staff Training stays strictly local without calling Daraja APIs
  if (config.mode === 'instant_demo') {
    return {
      success: true,
      checkoutRequestId: fallbackCheckoutId,
      CheckoutRequestID: fallbackCheckoutId,
      merchantRequestId: fallbackMerchantId,
      responseCode: '0',
      responseDescription: 'Success. Request accepted for processing',
      customerMessage: `Success. Lipa Na M-PESA prompt dispatched to customer mobile (${displayFormatted}).`,
      formattedPhone: displayFormatted,
    };
  }

  const res = await fetch('/api/mpesa/stkpush', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: normalized,
      amount: request.amount,
      accountReference: request.accountReference || 'POS-SALE',
      storeId: request.storeId || getActiveTenantStoreId(),
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (res.ok) {
    if (contentType.includes('application/json')) {
      const data = await res.json();
      const resolvedCheckoutId = data.checkoutRequestId || data.CheckoutRequestID || fallbackCheckoutId;
      return {
        ...data,
        checkoutRequestId: resolvedCheckoutId,
        CheckoutRequestID: resolvedCheckoutId,
        formattedPhone: displayFormatted,
      };
    }
    return {
      success: true,
      checkoutRequestId: fallbackCheckoutId,
      CheckoutRequestID: fallbackCheckoutId,
      merchantRequestId: fallbackMerchantId,
      responseCode: '0',
      responseDescription: 'Success. Request accepted for processing',
      customerMessage: `Lipa Na M-PESA prompt sent to ${displayFormatted}.`,
      formattedPhone: displayFormatted,
    };
  }

  let errorMsg = `Server error (${res.status})`;
  if (contentType.includes('application/json')) {
    const errData = await res.json();
    errorMsg = errData.error || errData.responseDescription || errData.message || errorMsg;
  }
  throw new Error(errorMsg);
};

/**
 * Query STK Push status directly from Daraja via /api/mpesa/query
 */
export const queryMpesaStkStatus = async (
  checkoutRequestId: string,
  config?: MpesaConfig,
  _amount?: number
): Promise<StkStatusResponse | null> => {
  if (!checkoutRequestId) return null;
  const currentConfig = config || loadMpesaConfig();

  if (currentConfig.mode === 'instant_demo') {
    return {
      checkoutRequestId,
      CheckoutRequestID: checkoutRequestId,
      paid: false,
      status: 'PENDING',
      message: 'Awaiting instant demo confirmation...',
    };
  }

  try {
    const res = await fetch('/api/mpesa/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        checkoutRequestId,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const isPaid = Boolean(
        data?.paid === true ||
          String(data?.ResultCode ?? '') === '0' ||
          data?.status === 'COMPLETED'
      );
      const receipt = String(data?.MpesaReceiptNumber || data?.mpesaReceiptNumber || '').trim();
      return {
        ...data,
        checkoutRequestId: data?.checkoutRequestId || data?.CheckoutRequestID || checkoutRequestId,
        CheckoutRequestID: data?.CheckoutRequestID || data?.checkoutRequestId || checkoutRequestId,
        paid: isPaid,
        status: isPaid ? 'COMPLETED' : (data?.status || 'PENDING'),
        ...(receipt ? { MpesaReceiptNumber: receipt, mpesaReceiptNumber: receipt } : {}),
        ResultDesc: data?.ResultDesc || data?.resultDesc || '',
        resultDesc: data?.resultDesc || data?.ResultDesc || '',
      };
    }
  } catch (err) {
    console.warn('Query STK status error:', err);
  }
  return null;
};
