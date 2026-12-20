import type {
  CartItem,
  Expense,
  PaymentBreakdown,
  PaymentMethod,
  Product,
  Role,
  StoreSubscriptionProfile,
  SubscriptionPlanType,
  SubscriptionStatus,
  Transaction,
  User,
} from '../types';
import { getUserRoles } from './permissions';
import { getLocalDateString } from './dateHelpers';
import { normalizeLanguageCode } from './i18n';
import { normalizeCurrencyCode } from './currency';
import { normalizeExpenseCategories } from './expenseCategories';

const VALID_PAYMENT_METHODS: ReadonlySet<string> = new Set([
  'cash',
  'credit_card',
  'cheque',
  'mpesa',
  'upi',
  'bank_transfer',
  'Bank',
  'wallet',
  'credit',
]);

const VALID_PLAN_TYPES: ReadonlySet<string> = new Set([
  'trial',
  'monthly',
  'quarterly',
  'biannual',
  'annual',
]);

const VALID_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'trial',
  'active',
  'expired',
  'suspended',
]);

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function toOptionalFiniteNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toOptionalIsoTimestamp(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as any;
    if (typeof obj.toDate === 'function') {
      try {
        const d = obj.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
      } catch {}
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const ms = obj.seconds * 1000 + Math.round((Number(obj.nanoseconds) || 0) / 1e6);
      return new Date(ms).toISOString();
    }
  }
  return undefined;
}

function toPaymentMethod(value: unknown, fallback: PaymentMethod = 'cash'): PaymentMethod {
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'bank') return 'Bank';
    if (VALID_PAYMENT_METHODS.has(value)) {
      return value as PaymentMethod;
    }
  }
  return fallback;
}

export function normalizeProductRecord(raw: any): Product | null {
  if (!raw || typeof raw !== 'object') return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : String(raw.id || raw.sku || raw.barcode || `prod_${Date.now()}`);

  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : 'Unnamed Item';

  const costPrice = toFiniteNumber(raw.costPrice, toFiniteNumber(raw.buyingPrice, 0));
  const buyingPrice = toFiniteNumber(raw.buyingPrice, costPrice);
  const sellingPrice = toFiniteNumber(raw.sellingPrice, toFiniteNumber(raw.price, 0));
  const stockQuantity = toFiniteNumber(raw.stockQuantity, toFiniteNumber(raw.stock, 0));
  const minStockAlert = toFiniteNumber(raw.minStockAlert, 5);

  let normalizedStoreStock: Record<string, number> | undefined = undefined;
  if (raw.storeStock && typeof raw.storeStock === 'object' && !Array.isArray(raw.storeStock)) {
    const entries: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw.storeStock)) {
      if (k) {
        entries[k] = toFiniteNumber(v, 0);
      }
    }
    normalizedStoreStock = entries;
  }

  const normalizedCreatedAt =
    typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt.trim() : '';
  const normalizedUpdatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
      ? raw.updatedAt.trim()
      : normalizedCreatedAt;

  const resolvedImageUrl =
    typeof raw.imageUrl === 'string' && raw.imageUrl.trim()
      ? raw.imageUrl.trim()
      : typeof raw.photoUrl === 'string' && raw.photoUrl.trim()
      ? raw.photoUrl.trim()
      : typeof raw.thumbnail === 'string' && raw.thumbnail.trim()
      ? raw.thumbnail.trim()
      : '';

  return {
    ...raw,
    id,
    name,
    sku: typeof raw.sku === 'string' ? raw.sku : '',
    barcode: typeof raw.barcode === 'string' ? raw.barcode : '',
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim()
        : 'General',
    subcategory: typeof raw.subcategory === 'string' ? raw.subcategory : '',
    sizeCapacity: typeof raw.sizeCapacity === 'string' ? raw.sizeCapacity : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    costPrice,
    buyingPrice,
    sellingPrice,
    stockQuantity,
    stock: stockQuantity,
    minStockAlert,
    unit: typeof raw.unit === 'string' && raw.unit.trim() ? raw.unit.trim() : 'pcs',
    supplierId: typeof raw.supplierId === 'string' ? raw.supplierId : '',
    supplierName: typeof raw.supplierName === 'string' ? raw.supplierName : '',
    imageUrl: resolvedImageUrl,
    ...(normalizedStoreStock ? { storeStock: normalizedStoreStock } : {}),
    createdAt: normalizedCreatedAt,
    updatedAt: normalizedUpdatedAt,
  };
}

export function normalizeProductsList(list: unknown): Product[] {
  if (!Array.isArray(list)) return [];
  const result: Product[] = [];
  for (const item of list) {
    const normalized = normalizeProductRecord(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

export function normalizeCartItemRecord(raw: any): CartItem {
  const normalizedProduct =
    normalizeProductRecord(raw?.product) ||
    normalizeProductRecord({
      id: raw?.productId || raw?.id || 'legacy-item',
      name: raw?.productName || raw?.name || 'Item',
      sku: raw?.sku || '',
      sellingPrice: toFiniteNumber(raw?.unitPrice, 0),
      costPrice: toFiniteNumber(raw?.costPrice, 0),
      unit: raw?.unit || 'pcs',
      stockQuantity: 0,
    })!;

  const quantity = toFiniteNumber(raw?.quantity, 1);
  const unitPrice = toFiniteNumber(raw?.unitPrice, normalizedProduct.sellingPrice);
  const discount = toFiniteNumber(raw?.discount, 0);
  const computedTotal = Math.max(0, quantity * unitPrice - discount);
  const total = toFiniteNumber(raw?.total, computedTotal);

  return {
    ...raw,
    product: normalizedProduct,
    quantity,
    unitPrice,
    ...(raw?.originalPrice !== undefined
      ? { originalPrice: toFiniteNumber(raw.originalPrice, normalizedProduct.sellingPrice) }
      : {}),
    ...(raw?.soldPrice !== undefined
      ? { soldPrice: toFiniteNumber(raw.soldPrice, unitPrice) }
      : {}),
    discount,
    total,
    ...(raw?.freeQuantity !== undefined
      ? { freeQuantity: toFiniteNumber(raw.freeQuantity, 0) }
      : {}),
    ...(raw?.customCount !== undefined
      ? { customCount: toFiniteNumber(raw.customCount, 0) }
      : {}),
  };
}

export function normalizeTransactionRecord(raw: any): Transaction | null {
  if (!raw || typeof raw !== 'object') return null;

  const fallbackIso = new Date().toISOString();
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : String(raw.id || raw.receiptNumber || `tx_${Date.now()}`);

  const date =
    typeof raw.date === 'string' && raw.date.trim()
      ? raw.date
      : fallbackIso;

  let saleDate: string | undefined =
    typeof raw.saleDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.saleDate.trim())
      ? raw.saleDate.trim()
      : undefined;
  if (!saleDate) {
    const parsedDate = new Date(date);
    if (!Number.isNaN(parsedDate.getTime())) {
      saleDate = getLocalDateString(parsedDate);
    }
  }

  const items: CartItem[] = Array.isArray(raw.items)
    ? raw.items.filter(Boolean).map(normalizeCartItemRecord)
    : [];

  const grandTotal = toFiniteNumber(
    raw.grandTotal,
    toFiniteNumber(raw.totalAmount, toFiniteNumber(raw.total, 0))
  );
  const subtotal = toFiniteNumber(raw.subtotal, grandTotal);
  const discountTotal = toFiniteNumber(raw.discountTotal, 0);
  const taxTotal = toFiniteNumber(raw.taxTotal, 0);
  const amountPaid = toFiniteNumber(raw.amountPaid, grandTotal);
  const balanceDue = toFiniteNumber(raw.balanceDue, Math.max(0, grandTotal - amountPaid));

  const paymentStatus: 'Paid' | 'Partial' | 'Unpaid' =
    raw.paymentStatus === 'Paid' || raw.paymentStatus === 'Partial' || raw.paymentStatus === 'Unpaid'
      ? raw.paymentStatus
      : balanceDue <= 0.01
      ? 'Paid'
      : amountPaid > 0
      ? 'Partial'
      : 'Unpaid';

  const payments: PaymentBreakdown[] = Array.isArray(raw.payments)
    ? raw.payments
        .filter((p: any) => p && typeof p === 'object')
        .map((p: any) => ({
          ...p,
          method: toPaymentMethod(p.method, 'cash'),
          amount: toFiniteNumber(p.amount, 0),
          ...(typeof p.reference === 'string' ? { reference: p.reference } : {}),
        }))
    : raw.paymentMethod
    ? [{ method: toPaymentMethod(raw.paymentMethod, 'cash'), amount: amountPaid }]
    : [];

  const returnStatus: 'None' | 'Partial Return' | 'Full Return' =
    raw.returnStatus === 'Partial Return' ||
    raw.returnStatus === 'Full Return' ||
    raw.returnStatus === 'None'
      ? raw.returnStatus
      : 'None';

  const normalizedUpdatedAt = toOptionalIsoTimestamp(raw.updatedAt);
  const normalizedEditedAt = toOptionalIsoTimestamp(raw.editedAt);

  return {
    ...raw,
    id,
    receiptNumber:
      typeof raw.receiptNumber === 'string' && raw.receiptNumber.trim()
        ? raw.receiptNumber
        : id,
    date,
    ...(saleDate ? { saleDate } : {}),
    items,
    subtotal,
    discountTotal,
    taxTotal,
    grandTotal,
    amountPaid,
    balanceDue,
    paymentStatus,
    payments,
    cashierName:
      typeof raw.cashierName === 'string' && raw.cashierName.trim()
        ? raw.cashierName
        : 'Staff',
    cashierId: typeof raw.cashierId === 'string' ? raw.cashierId : '',
    returnedAmount: toFiniteNumber(raw.returnedAmount, 0),
    returnStatus,
    ...(normalizedUpdatedAt ? { updatedAt: normalizedUpdatedAt } : {}),
    ...(normalizedEditedAt ? { editedAt: normalizedEditedAt } : {}),
  };
}

export function normalizeTransactionsList(list: unknown): Transaction[] {
  if (!Array.isArray(list)) return [];
  const result: Transaction[] = [];
  for (const item of list) {
    const normalized = normalizeTransactionRecord(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

export function normalizeExpenseRecord(raw: any): Expense | null {
  if (!raw || typeof raw !== 'object') return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : String(raw.id || `exp_${Date.now()}`);

  const normalizedUpdatedAt = toOptionalIsoTimestamp(raw.updatedAt);

  return {
    ...raw,
    id,
    date:
      typeof raw.date === 'string' && raw.date.trim()
        ? raw.date
        : new Date().toISOString(),
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim()
        : 'Miscellaneous',
    description: typeof raw.description === 'string' ? raw.description : '',
    amount: toFiniteNumber(raw.amount, 0),
    paymentMethod: toPaymentMethod(raw.paymentMethod, 'cash'),
    recordedBy:
      typeof raw.recordedBy === 'string' && raw.recordedBy.trim()
        ? raw.recordedBy
        : 'Staff',
    status:
      raw.status === 'Paid' || raw.status === 'Due' || raw.status === 'Overdue'
        ? raw.status
        : 'Paid',
    recurringType: raw.recurringType || 'One-Time',
    ...(normalizedUpdatedAt ? { updatedAt: normalizedUpdatedAt } : {}),
  };
}

export function normalizeExpensesList(list: unknown): Expense[] {
  if (!Array.isArray(list)) return [];
  const result: Expense[] = [];
  for (const item of list) {
    const normalized = normalizeExpenseRecord(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

export function normalizeUserRecord(raw: any): User | null {
  if (!raw || typeof raw !== 'object') return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : String(raw.id || `usr_${Date.now()}`);

  const resolvedRoles = getUserRoles(raw);
  const existingRoles = Array.isArray(raw.roles)
    ? raw.roles.filter((r: any): r is Role => typeof r === 'string' && r.trim().length > 0)
    : [];
  const combinedRoles = Array.from(new Set([...existingRoles, ...resolvedRoles]));
  const primaryRole: Role =
    typeof raw.role === 'string' && raw.role.trim()
      ? raw.role
      : combinedRoles[0] || 'Cashier';

  const commissionRate = toOptionalFiniteNumber(raw.commissionRate);
  const fixedCommissionPerSale = toOptionalFiniteNumber(raw.fixedCommissionPerSale);
  const dailySalesTarget = toOptionalFiniteNumber(raw.dailySalesTarget);
  const profitShareRate = toOptionalFiniteNumber(raw.profitShareRate);
  const basePayRate = toOptionalFiniteNumber(raw.basePayRate);
  const fixedAllowance = toOptionalFiniteNumber(raw.fixedAllowance);

  const normalizedUpdatedAt = toOptionalIsoTimestamp(raw.updatedAt);

  return {
    ...raw,
    id,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : 'Staff Member',
    role: primaryRole,
    roles: combinedRoles.length > 0 ? combinedRoles : [primaryRole],
    email: typeof raw.email === 'string' ? raw.email : '',
    pin: typeof raw.pin === 'string' && raw.pin.trim() ? raw.pin.trim() : '',
    status: raw.status === 'inactive' ? 'inactive' : 'active',
    ...(commissionRate !== undefined ? { commissionRate } : {}),
    ...(fixedCommissionPerSale !== undefined ? { fixedCommissionPerSale } : {}),
    ...(dailySalesTarget !== undefined ? { dailySalesTarget } : {}),
    ...(profitShareRate !== undefined ? { profitShareRate } : {}),
    ...(basePayRate !== undefined ? { basePayRate } : {}),
    ...(fixedAllowance !== undefined ? { fixedAllowance } : {}),
    ...(Array.isArray(raw.assignedBranchIds)
      ? {
          assignedBranchIds: raw.assignedBranchIds.filter(
            (bid: unknown): bid is string => typeof bid === 'string' && bid.trim().length > 0
          ),
        }
      : {}),
    ...(normalizedUpdatedAt ? { updatedAt: normalizedUpdatedAt } : {}),
  };
}

export function normalizeUsersList(list: unknown): User[] {
  if (!Array.isArray(list)) return [];
  const result: User[] = [];
  for (const item of list) {
    const normalized = normalizeUserRecord(item);
    if (normalized) result.push(normalized);
  }
  return result;
}

export function normalizeStoreProfileRecord(raw: any): StoreSubscriptionProfile | null {
  if (!raw || typeof raw !== 'object') return null;

  const fallbackIso = new Date().toISOString();
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : String(raw.id || raw.storeId || '');
  if (!id) return null;

  const planType: SubscriptionPlanType =
    typeof raw.planType === 'string' && VALID_PLAN_TYPES.has(raw.planType)
      ? (raw.planType as SubscriptionPlanType)
      : 'trial';

  const subscriptionStatus: SubscriptionStatus =
    typeof raw.subscriptionStatus === 'string' &&
    VALID_SUBSCRIPTION_STATUSES.has(raw.subscriptionStatus)
      ? (raw.subscriptionStatus as SubscriptionStatus)
      : 'trial';

  const rawSettings =
    raw.settings && typeof raw.settings === 'object' ? raw.settings : undefined;

  const normalizedSettings = rawSettings
    ? {
        ...rawSettings,
        ...(typeof rawSettings.language === 'string'
          ? { language: normalizeLanguageCode(rawSettings.language) }
          : {}),
        ...(typeof rawSettings.currency === 'string'
          ? { currency: normalizeCurrencyCode(rawSettings.currency) }
          : {}),
        ...(Array.isArray(rawSettings.expenseCategories)
          ? { expenseCategories: normalizeExpenseCategories(rawSettings.expenseCategories) }
          : {}),
      }
    : undefined;

  const taxMode =
    raw.taxMode === 'none' || raw.taxMode === 'tot' || raw.taxMode === 'vat'
      ? raw.taxMode
      : 'none';

  const rawBusinessTypes = Array.isArray(raw.businessTypes)
    ? raw.businessTypes
    : Array.isArray(raw.storeSettings?.businessTypes)
    ? raw.storeSettings.businessTypes
    : undefined;
  const rawCustomLines = Array.isArray(raw.customBusinessLines)
    ? raw.customBusinessLines
    : Array.isArray(raw.storeSettings?.customBusinessLines)
    ? raw.storeSettings.customBusinessLines
    : undefined;

  const resolvedStoreName =
    (typeof raw.storeName === 'string' && raw.storeName.trim()) ||
    (typeof raw.storeSettings?.storeName === 'string' && raw.storeSettings.storeName.trim()) ||
    'Rofani POS Store';
  const resolvedPhone =
    (typeof raw.phone === 'string' && raw.phone.trim()) ||
    (typeof raw.storeSettings?.phone === 'string' && raw.storeSettings.phone.trim()) ||
    '';
  const resolvedTill =
    (typeof raw.mpesaShortcode === 'string' && raw.mpesaShortcode.trim()) ||
    (typeof raw.tillNumber === 'string' && raw.tillNumber.trim()) ||
    (typeof raw.mpesaTill === 'string' && raw.mpesaTill.trim()) ||
    (typeof raw.paybillTillNumber === 'string' && raw.paybillTillNumber.trim()) ||
    (typeof raw.storeSettings?.paybillTillNumber === 'string' &&
      raw.storeSettings.paybillTillNumber.trim()) ||
    (typeof raw.storeSettings?.tillNumber === 'string' && raw.storeSettings.tillNumber.trim()) ||
    (typeof raw.storeSettings?.mpesaTill === 'string' && raw.storeSettings.mpesaTill.trim()) ||
    '';
  const resolvedLocationAddress =
    (typeof raw.locationPin?.address === 'string' && raw.locationPin.address.trim()) ||
    (typeof raw.branchAddress === 'string' && raw.branchAddress.trim()) ||
    (typeof raw.address === 'string' && raw.address.trim()) ||
    (typeof raw.location === 'string' && raw.location.trim()) ||
    (typeof raw.storeSettings?.address === 'string' && raw.storeSettings.address.trim()) ||
    (typeof raw.storeSettings?.location === 'string' && raw.storeSettings.location.trim()) ||
    (typeof raw.storeSettings?.branchLocation === 'string' &&
      raw.storeSettings.branchLocation.trim()) ||
    '';

  return {
    ...raw,
    id,
    ownerUid: typeof raw.ownerUid === 'string' ? raw.ownerUid : '',
    ownerEmail: typeof raw.ownerEmail === 'string' ? raw.ownerEmail : '',
    storeName: resolvedStoreName,
    phone: resolvedPhone,
    ...(resolvedTill
      ? {
          mpesaShortcode: resolvedTill,
          tillNumber: resolvedTill,
          mpesaTill: resolvedTill,
        }
      : {}),
    ...(resolvedLocationAddress
      ? {
          branchAddress:
            (typeof raw.branchAddress === 'string' && raw.branchAddress.trim()) ||
            resolvedLocationAddress,
          location:
            (typeof raw.location === 'string' && raw.location.trim()) || resolvedLocationAddress,
          address:
            (typeof raw.address === 'string' && raw.address.trim()) || resolvedLocationAddress,
          locationPin: {
            country: 'Kenya',
            city: typeof raw.branchCity === 'string' ? raw.branchCity : '',
            ...(raw.locationPin && typeof raw.locationPin === 'object' ? raw.locationPin : {}),
            address: resolvedLocationAddress,
          },
        }
      : {}),
    planType,
    subscriptionStatus,
    expiresAt:
      typeof raw.expiresAt === 'string' && raw.expiresAt.trim()
        ? raw.expiresAt
        : typeof raw.expiryDate === 'string' && raw.expiryDate.trim()
        ? raw.expiryDate
        : fallbackIso,
    taxMode,
    ...(rawBusinessTypes ? { businessTypes: rawBusinessTypes } : {}),
    ...(rawCustomLines ? { customBusinessLines: rawCustomLines } : {}),
    ...(normalizedSettings ? { settings: normalizedSettings } : {}),
    ...(typeof raw.masterPin === 'string' && raw.masterPin.trim()
      ? { masterPin: raw.masterPin.trim() }
      : {}),
    ...(typeof raw.masterPinUpdatedAt === 'string' && raw.masterPinUpdatedAt.trim()
      ? { masterPinUpdatedAt: raw.masterPinUpdatedAt.trim() }
      : {}),
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt
        : fallbackIso,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : fallbackIso,
  };
}
