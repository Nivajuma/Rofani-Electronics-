import { Customer, Transaction } from '../types';
import { safeGetJSON, safeSetJSON } from './safeStorage';
import { getActiveStoreCurrency } from './currency';

export interface NormalizedKenyanPhone {
  e164: string;
  digits254: string;
  localDisplay: string;
  valid: boolean;
  raw: string;
}

export function normalizeKenyanSmsPhone(raw?: string | null): NormalizedKenyanPhone {
  const rawStr = typeof raw === 'string' ? raw.trim() : '';
  if (!rawStr) {
    return { e164: '', digits254: '', localDisplay: '', valid: false, raw: '' };
  }

  const cleaned = rawStr.replace(/[^\d+]/g, '');
  if (!cleaned) {
    return { e164: '', digits254: '', localDisplay: '', valid: false, raw: rawStr };
  }

  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  digits = digits.replace(/\D/g, '');

  if (digits.startsWith('00254')) {
    digits = digits.slice(2);
  }

  if (/^0[71]\d{8}$/.test(digits)) {
    digits = `254${digits.slice(1)}`;
  } else if (/^[71]\d{8}$/.test(digits)) {
    digits = `254${digits}`;
  } else if (/^254[71]\d{8}$/.test(digits)) {
    // Already 2547xxxxxxxx or 2541xxxxxxxx
  } else {
    return { e164: '', digits254: '', localDisplay: '', valid: false, raw: rawStr };
  }

  const subscriber = digits.slice(3); // 9 digits
  const e164 = `+${digits}`;
  const localDisplay = `+254 ${subscriber.slice(0, 3)} ${subscriber.slice(3, 6)} ${subscriber.slice(6)}`;

  return {
    e164,
    digits254: digits,
    localDisplay,
    valid: true,
    raw: rawStr,
  };
}

export function resolveCustomerBestPhone(customer: Customer): NormalizedKenyanPhone {
  const primary = normalizeKenyanSmsPhone(customer.phone);
  if (primary.valid) return primary;

  if (Array.isArray(customer.contactsList)) {
    const sorted = [...customer.contactsList].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
    for (const contact of sorted) {
      const candidate = normalizeKenyanSmsPhone(contact?.phone);
      if (candidate.valid) return candidate;
    }
  }

  return primary;
}

export function getCustomerBalanceDue(customer: Customer): number {
  const bal = Number(customer.currentBalanceDue ?? customer.debtBalance ?? 0);
  return Number.isFinite(bal) && bal > 0 ? bal : 0;
}

export function countCustomerPurchases(
  customers: Customer[],
  transactions: Transaction[]
): Map<string, number> {
  const counts = new Map<string, number>();
  const phoneToCustomerIds = new Map<string, string[]>();

  customers.forEach((c) => {
    counts.set(c.id, 0);
    const norm = resolveCustomerBestPhone(c);
    if (norm.valid) {
      const list = phoneToCustomerIds.get(norm.e164) || [];
      list.push(c.id);
      phoneToCustomerIds.set(norm.e164, list);
    }
  });

  transactions.forEach((tx) => {
    if (tx.customerId && counts.has(tx.customerId)) {
      counts.set(tx.customerId, (counts.get(tx.customerId) || 0) + 1);
      return;
    }
    if (tx.customerPhone) {
      const txNorm = normalizeKenyanSmsPhone(tx.customerPhone);
      if (txNorm.valid) {
        const matchedIds = phoneToCustomerIds.get(txNorm.e164);
        if (matchedIds && matchedIds.length > 0) {
          const targetId = matchedIds[0];
          counts.set(targetId, (counts.get(targetId) || 0) + 1);
        }
      }
    }
  });

  return counts;
}

export function interpolateSmsTemplate(
  template: string,
  vars: {
    customerName?: string;
    shopName?: string;
    balanceDue?: number;
    currency?: string;
    dueDate?: string;
  }
): string {
  const firstName = (vars.customerName || 'Valued Customer').trim() || 'Valued Customer';
  const shopName = (vars.shopName || 'Our Shop').trim() || 'Our Shop';
  const currency = vars.currency || getActiveStoreCurrency();
  const bal = Math.max(0, Number(vars.balanceDue || 0));
  const formattedBalance = `${currency} ${bal.toLocaleString()}`;
  const formattedDueDate = (vars.dueDate || '').trim() || 'as soon as possible';

  return (template || '')
    .replace(/\{customer_name\}/gi, firstName)
    .replace(/\{shop_name\}/gi, shopName)
    .replace(/\{balance_due\}/gi, formattedBalance)
    .replace(/\{due_date\}/gi, formattedDueDate);
}

export function calculateSmsSegments(text: string): {
  length: number;
  segments: number;
  charsPerSms: number;
  charsRemainingInSegment: number;
} {
  const charsPerSms = 160;
  const length = (text || '').length;
  const segments = length === 0 ? 1 : Math.ceil(length / charsPerSms);
  const charsRemainingInSegment =
    length === 0 ? charsPerSms : segments * charsPerSms - length;
  return {
    length,
    segments,
    charsPerSms,
    charsRemainingInSegment,
  };
}

export function buildPhoneSmsUri(phones: string[], message: string): string {
  const cleaned = phones
    .map((p) => normalizeKenyanSmsPhone(p))
    .filter((n) => n.valid)
    .map((n) => n.e164);

  if (cleaned.length === 0) return '';
  const targets = cleaned.join(',');
  const encodedBody = encodeURIComponent((message || '').trim());
  const isAppleDevice =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/i.test(navigator.userAgent || '');
  const separator = isAppleDevice ? '&' : '?';
  return encodedBody ? `sms:${targets}${separator}body=${encodedBody}` : `sms:${targets}`;
}

export interface BulkSmsTemplateItem {
  id: string;
  label: string;
  badge: string;
  suggestedAudience: 'all' | 'credit' | 'repeat';
  body: string;
}

export const BULK_SMS_TEMPLATES: BulkSmsTemplateItem[] = [
  {
    id: 'new_stock',
    label: 'New Stock Arrival',
    badge: 'Inventory',
    suggestedAudience: 'all',
    body: 'Hi {customer_name}, fresh new stock has just arrived at {shop_name}! Visit us today or reply to book your items while stocks last.',
  },
  {
    id: 'special_discount',
    label: 'Special Discount / Sale',
    badge: 'Promo',
    suggestedAudience: 'repeat',
    body: 'Hello {customer_name}! Enjoy special promo discounts this week at {shop_name}. Drop by today for great deals for our loyal customers!',
  },
  {
    id: 'payment_reminder',
    label: 'Payment / Balance Reminder',
    badge: 'Credit Due',
    suggestedAudience: 'credit',
    body: 'Hello {customer_name}, friendly reminder from {shop_name} regarding your pending balance of {balance_due}, due on {due_date}. Thank you for your continued business!',
  },
  {
    id: 'holiday_greeting',
    label: 'Holiday Greeting',
    badge: 'Greeting',
    suggestedAudience: 'all',
    body: 'Warm greetings {customer_name} from {shop_name}! Wishing you and your family happy holidays. We look forward to serving you soon!',
  },
];

export interface BulkSmsCampaignLog {
  id: string;
  storeId: string;
  createdAt: string;
  mode: 'gateway' | 'phone_sms' | 'whatsapp_queue';
  provider?: string;
  templateLabel: string;
  messagePreview: string;
  totalSelected: number;
  sentCount: number;
  failedCount: number;
}

const getBulkSmsLogStorageKey = (storeId: string): string => {
  const safeId = (storeId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `rofani_bulk_sms_logs_${safeId}`;
};

export function loadBulkSmsLogsLocal(storeId: string): BulkSmsCampaignLog[] {
  const list = safeGetJSON<BulkSmsCampaignLog[]>(
    getBulkSmsLogStorageKey(storeId),
    [],
    (val) => Array.isArray(val)
  );
  return Array.isArray(list) ? list : [];
}

export function saveBulkSmsLogLocal(storeId: string, entry: BulkSmsCampaignLog): BulkSmsCampaignLog[] {
  const existing = loadBulkSmsLogsLocal(storeId);
  const next = [entry, ...existing].slice(0, 30);
  safeSetJSON(getBulkSmsLogStorageKey(storeId), next);
  return next;
}
