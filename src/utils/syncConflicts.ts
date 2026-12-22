import { Customer, Expense, Product, Supplier, Transaction, User } from '../types';
import { formatMoney } from './currency';

export type SyncConflictRecordType =
  | 'product'
  | 'customer'
  | 'supplier'
  | 'transaction'
  | 'expense'
  | 'user';

export interface ConflictFieldDiff {
  key: string;
  label: string;
  localValue: any;
  remoteValue: any;
  formattedLocal: string;
  formattedRemote: string;
  numericDelta?: number;
  isCurrency?: boolean;
  isCritical?: boolean;
}

export interface SyncConflict<T = Record<string, any>> {
  id: string;
  fingerprint: string;
  recordType: SyncConflictRecordType;
  recordId: string;
  recordLabel: string;
  recordSublabel?: string;
  sharedTimestampMs: number;
  sharedTimestampIso: string;
  detectedAt: string;
  sourceLabel: string;
  localRecord: T;
  remoteRecord: T;
  diffs: ConflictFieldDiff[];
  allComparableFields: ConflictFieldDiff[];
}

export type ConflictResolutionChoice = 'local' | 'remote' | 'custom';

export function parseTimestampMs(val?: string | number): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  if (!val || typeof val !== 'string') return 0;
  const trimmed = val.trim();
  if (!trimmed) return 0;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : 0;
}

export function getRecordTimestampInfo(
  recordType: SyncConflictRecordType,
  record: Record<string, any> | null | undefined
): { ms: number; iso: string } {
  if (!record || typeof record !== 'object') {
    return { ms: 0, iso: '' };
  }

  let candidate: string | number | undefined;
  if (recordType === 'transaction') {
    candidate = record.editedAt || record.updatedAt || record.timestamp || record.date;
  } else if (recordType === 'expense') {
    candidate = record.updatedAt || record.date;
  } else {
    candidate = record.updatedAt;
  }

  const ms = parseTimestampMs(candidate);
  if (ms <= 0) return { ms: 0, iso: '' };
  const iso =
    typeof candidate === 'string' && candidate.trim()
      ? candidate.trim()
      : new Date(ms).toISOString();
  return { ms, iso };
}

const CURRENCY_KEYS = new Set([
  'costPrice',
  'buyingPrice',
  'sellingPrice',
  'totalPurchases',
  'currentBalanceDue',
  'debtBalance',
  'creditLimit',
  'totalSuppliedValue',
  'currentBalance',
  'subtotal',
  'discountTotal',
  'taxTotal',
  'grandTotal',
  'total',
  'totalAmount',
  'amountPaid',
  'balanceDue',
  'amount',
  'basePayRate',
  'fixedAllowance',
  'dailySalesTarget',
  'fixedCommissionPerSale',
]);

const CRITICAL_KEYS = new Set([
  'name',
  'sellingPrice',
  'costPrice',
  'stockQuantity',
  'grandTotal',
  'amountPaid',
  'balanceDue',
  'paymentStatus',
  'amount',
  'currentBalanceDue',
  'pin',
  'role',
  'roles',
  'basePayRate',
  'status',
]);

const NUMERIC_COMPARABLE_KEYS = new Set([
  ...CURRENCY_KEYS,
  'stockQuantity',
  'stock',
  'minStockAlert',
  'profitMargin',
  'profitShareRate',
  'commissionRate',
  'quantity',
  'freeQuantity',
  'customCount',
  'returnedAmount',
]);

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  sku: 'SKU',
  barcode: 'Barcode',
  category: 'Category',
  subcategory: 'Subcategory',
  sizeCapacity: 'Size / Capacity',
  description: 'Description',
  costPrice: 'Buying / Cost Price',
  buyingPrice: 'Buying Price',
  sellingPrice: 'Selling Price',
  profitMargin: 'Profit Margin',
  stockQuantity: 'Stock Quantity',
  stock: 'Stock Count',
  minStockAlert: 'Min Stock Alert',
  unit: 'Unit',
  supplierId: 'Supplier ID',
  supplierName: 'Supplier',
  kraTaxType: 'KRA Tax Classification',
  storeStock: 'Store Stock Allocation',
  imageUrl: 'Product Image',
  phone: 'Phone Number',
  email: 'Email Address',
  address: 'Address',
  totalPurchases: 'Total Purchases',
  currentBalanceDue: 'Balance Due',
  creditLimit: 'Credit Limit',
  kraPin: 'KRA PIN',
  customerType: 'Customer Type',
  contactPerson: 'Contact Person',
  totalSuppliedValue: 'Total Supplied Value',
  paymentTerms: 'Payment Terms',
  bankDetails: 'Bank / Payment Details',
  categorySpecialty: 'Category Specialty',
  contactsList: 'Contacts List',
  receiptNumber: 'Receipt Number',
  items: 'Line Items',
  subtotal: 'Subtotal',
  discountTotal: 'Discount Total',
  taxTotal: 'Tax Total',
  grandTotal: 'Grand Total',
  amountPaid: 'Amount Paid',
  balanceDue: 'Balance Due',
  paymentStatus: 'Payment Status',
  payments: 'Payment Breakdown',
  customerName: 'Customer Name',
  cashierName: 'Cashier',
  salesRepName: 'Sales Rep',
  date: 'Date / Time',
  amount: 'Amount',
  paymentMethod: 'Payment Method',
  recordedBy: 'Recorded By',
  receiptNo: 'Receipt Ref',
  status: 'Status',
  recurringType: 'Frequency',
  role: 'Primary Role',
  roles: 'Assigned Roles',
  pin: 'Terminal PIN',
  department: 'Department',
  payType: 'Pay Type',
  payCycle: 'Pay Cycle',
  basePayRate: 'Base Pay Rate',
  fixedAllowance: 'Fixed Allowance',
  commissionRate: 'Commission Rate (%)',
  commissionType: 'Commission Model',
  notes: 'Notes',
};

const IGNORED_DIFF_KEYS = new Set([
  'id',
  'updatedAt',
  'editedAt',
  'createdAt',
  'syncedAt',
  'timestamp',
  '_deleted',
  'storeId',
  'synced',
  'isSynced',
  'offlineSynced',
  'localUpdatedAt',
  'deviceUpdatedAt',
  'saleDate',
  'profitMargin',
]);

const NEAR_MATCH_TIMESTAMP_WINDOW_MS = 1500;

function stableNormalize(val: any, key?: string): any {
  if (val === undefined || val === null) return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return Math.round(val * 10000) / 10000;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim().replace(/\s+/g, ' ');
    if (trimmed === '') return null;
    if (key && NUMERIC_COMPARABLE_KEYS.has(key)) {
      const parsedNum = Number(trimmed);
      if (Number.isFinite(parsedNum)) {
        return Math.round(parsedNum * 10000) / 10000;
      }
    }
    return trimmed;
  }
  if (Array.isArray(val)) {
    const normalizedItems = val
      .map((v) => stableNormalize(v))
      .filter((v) => v !== undefined);
    if (normalizedItems.length === 0) return null;
    if (
      (key === 'roles' || key === 'assignedRoles' || key === 'assignedBranchIds') &&
      normalizedItems.every((v) => typeof v === 'string')
    ) {
      return Array.from(new Set(normalizedItems as string[])).sort();
    }
    return normalizedItems;
  }
  if (typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const objKey of Object.keys(val).sort()) {
      const normalized = stableNormalize(val[objKey], objKey);
      if (normalized !== null) {
        out[objKey] = normalized;
      }
    }
    return Object.keys(out).length === 0 ? null : out;
  }
  return val;
}

function deepEqualNormalized(a: any, b: any, key?: string): boolean {
  const na = stableNormalize(a, key);
  const nb = stableNormalize(b, key);
  return JSON.stringify(na) === JSON.stringify(nb);
}

function isKeyRedundantAliasOrDefault(
  recordType: SyncConflictRecordType,
  key: string,
  localRecord: Record<string, any>,
  remoteRecord: Record<string, any>
): boolean {
  if (recordType === 'product') {
    if (key === 'buyingPrice') {
      if (
        localRecord?.costPrice !== undefined &&
        localRecord?.costPrice !== null &&
        remoteRecord?.costPrice !== undefined &&
        remoteRecord?.costPrice !== null
      ) {
        return true;
      }
      const localMatches = deepEqualNormalized(localRecord?.buyingPrice, localRecord?.costPrice, 'costPrice');
      const remoteMatches =
        remoteRecord?.buyingPrice === undefined ||
        remoteRecord?.buyingPrice === null ||
        deepEqualNormalized(remoteRecord?.buyingPrice, remoteRecord?.costPrice, 'costPrice');
      if (localMatches && remoteMatches) return true;
    }
    if (key === 'stock') {
      if (
        localRecord?.stockQuantity !== undefined &&
        localRecord?.stockQuantity !== null &&
        remoteRecord?.stockQuantity !== undefined &&
        remoteRecord?.stockQuantity !== null
      ) {
        return true;
      }
      const localMatches = deepEqualNormalized(localRecord?.stock, localRecord?.stockQuantity, 'stockQuantity');
      const remoteMatches =
        remoteRecord?.stock === undefined ||
        remoteRecord?.stock === null ||
        deepEqualNormalized(remoteRecord?.stock, remoteRecord?.stockQuantity, 'stockQuantity');
      if (localMatches && remoteMatches) return true;
    }
    if (key === 'storeStock') {
      const localEntries =
        localRecord?.storeStock && typeof localRecord.storeStock === 'object'
          ? Object.values(localRecord.storeStock)
          : null;
      const remoteEntries =
        remoteRecord?.storeStock && typeof remoteRecord.storeStock === 'object'
          ? Object.values(remoteRecord.storeStock)
          : null;
      if (
        localEntries &&
        remoteEntries &&
        localEntries.length <= 1 &&
        remoteEntries.length <= 1
      ) {
        const lVal = localEntries[0] ?? localRecord?.stockQuantity;
        const rVal = remoteEntries[0] ?? remoteRecord?.stockQuantity;
        if (
          deepEqualNormalized(lVal, localRecord?.stockQuantity, 'stockQuantity') &&
          deepEqualNormalized(rVal, remoteRecord?.stockQuantity, 'stockQuantity')
        ) {
          return true;
        }
      }
    }
    if (
      key === 'unit' &&
      (stableNormalize(localRecord?.unit, 'unit') ?? 'pcs') ===
        (stableNormalize(remoteRecord?.unit, 'unit') ?? 'pcs')
    ) {
      return true;
    }
    if (
      key === 'category' &&
      (stableNormalize(localRecord?.category, 'category') ?? 'General') ===
        (stableNormalize(remoteRecord?.category, 'category') ?? 'General')
    ) {
      return true;
    }
    if (
      key === 'minStockAlert' &&
      (stableNormalize(localRecord?.minStockAlert, 'minStockAlert') ?? 5) ===
        (stableNormalize(remoteRecord?.minStockAlert, 'minStockAlert') ?? 5)
    ) {
      return true;
    }
  }

  if (recordType === 'transaction') {
    if (key === 'total' || key === 'totalAmount') {
      if (
        localRecord?.grandTotal !== undefined &&
        localRecord?.grandTotal !== null &&
        remoteRecord?.grandTotal !== undefined &&
        remoteRecord?.grandTotal !== null
      ) {
        return true;
      }
      const lBase = localRecord?.grandTotal;
      const rBase = remoteRecord?.grandTotal;
      const lOk = localRecord?.[key] === undefined || deepEqualNormalized(localRecord?.[key], lBase, 'grandTotal');
      const rOk = remoteRecord?.[key] === undefined || deepEqualNormalized(remoteRecord?.[key], rBase, 'grandTotal');
      if (lOk && rOk) return true;
    }
    if (
      key === 'returnStatus' &&
      (stableNormalize(localRecord?.returnStatus) ?? 'None') ===
        (stableNormalize(remoteRecord?.returnStatus) ?? 'None')
    ) {
      return true;
    }
    if (
      key === 'returnedAmount' &&
      (stableNormalize(localRecord?.returnedAmount, 'returnedAmount') ?? 0) ===
        (stableNormalize(remoteRecord?.returnedAmount, 'returnedAmount') ?? 0)
    ) {
      return true;
    }
    if (
      key === 'cashierId' &&
      (stableNormalize(localRecord?.cashierId) === null ||
        stableNormalize(remoteRecord?.cashierId) === null)
    ) {
      return true;
    }
  }

  if (recordType === 'user') {
    if (key === 'assignedRoles') {
      if (Array.isArray(localRecord?.roles) && Array.isArray(remoteRecord?.roles)) {
        return true;
      }
      const lOk =
        localRecord?.assignedRoles === undefined ||
        deepEqualNormalized(localRecord?.assignedRoles, localRecord?.roles, 'roles');
      const rOk =
        remoteRecord?.assignedRoles === undefined ||
        deepEqualNormalized(remoteRecord?.assignedRoles, remoteRecord?.roles, 'roles');
      if (lOk && rOk) return true;
    }
    if (
      key === 'status' &&
      (stableNormalize(localRecord?.status) ?? 'active') ===
        (stableNormalize(remoteRecord?.status) ?? 'active')
    ) {
      return true;
    }
  }

  return false;
}

function isDiffSetObviouslyNonConflicting(diffs: ConflictFieldDiff[]): boolean {
  if (diffs.length === 0) return true;

  // 1. Additive-only differences: every differing field is empty on one side and populated on the other
  const isStrictlyAdditive = diffs.every((d) => {
    const l = stableNormalize(d.localValue);
    const r = stableNormalize(d.remoteValue);
    return l === null || r === null;
  });
  if (isStrictlyAdditive) return true;

  // 2. Non-critical metadata-only differences (e.g., notes, subcategory, unit formatting, paymentTerms)
  const hasAnyCriticalDiff = diffs.some((d) => Boolean(d.isCritical));
  if (!hasAnyCriticalDiff) return true;

  return false;
}

function enrichRecordFields<T extends Record<string, any>>(
  primary: T,
  secondary: T,
  recordType: SyncConflictRecordType
): T {
  const merged: Record<string, any> = { ...primary };
  for (const [k, secVal] of Object.entries(secondary || {})) {
    if (k === '_deleted') continue;
    const primNorm = stableNormalize(merged[k]);
    const secNorm = stableNormalize(secVal);
    if (primNorm === null && secNorm !== null) {
      merged[k] = secVal;
    }
  }
  if (recordType === 'product') {
    const primImg = typeof merged.imageUrl === 'string' ? merged.imageUrl.trim() : '';
    const secImg = typeof secondary?.imageUrl === 'string' ? secondary.imageUrl.trim() : '';
    const primValid = Boolean(primImg && !primImg.toLowerCase().startsWith('blob:'));
    const secValid = Boolean(secImg && !secImg.toLowerCase().startsWith('blob:'));
    if (!primValid) {
      merged.imageUrl = secValid ? secImg : '';
    }
  }
  if (recordType === 'user') {
    const primFp =
      merged.financialPermissions && typeof merged.financialPermissions === 'object'
        ? merged.financialPermissions
        : null;
    const secFp =
      secondary?.financialPermissions && typeof secondary.financialPermissions === 'object'
        ? secondary.financialPermissions
        : null;
    if (primFp || secFp) {
      merged.financialPermissions = {
        ...(secFp || {}),
        ...(primFp || {}),
      };
    }
    const primPerms =
      merged.permissions && typeof merged.permissions === 'object' ? merged.permissions : null;
    const secPerms =
      secondary?.permissions && typeof secondary.permissions === 'object'
        ? secondary.permissions
        : null;
    if (primPerms || secPerms) {
      merged.permissions = {
        ...(secPerms || {}),
        ...(primPerms || {}),
      };
    }
  }
  return merged as T;
}

function formatFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export function formatConflictValue(key: string, val: any): string {
  if (val === undefined || val === null || val === '') return '— (Empty)';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (CURRENCY_KEYS.has(key)) {
      return formatMoney(val, { showDecimals: !Number.isInteger(val) });
    }
    if (key === 'commissionRate' || key === 'profitMargin' || key === 'profitShareRate') {
      return `${val}%`;
    }
    return val.toLocaleString();
  }
  if (typeof val === 'string') {
    if (val.startsWith('data:image/')) {
      return '[Embedded Photo Asset]';
    }
    if (val.length > 140) {
      return `${val.slice(0, 137)}...`;
    }
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return 'None (0 items)';
    if (val.every((x) => typeof x === 'string' || typeof x === 'number')) {
      return val.join(', ');
    }
    if (key === 'items') {
      return `${val.length} item(s): ${val
        .slice(0, 3)
        .map((it: any) => `${it?.quantity || 1}x ${it?.product?.name || it?.productName || 'Item'}`)
        .join(', ')}${val.length > 3 ? '...' : ''}`;
    }
    if (key === 'payments') {
      return val
        .map((p: any) => `${p?.method || 'pay'}: ${formatMoney(Number(p?.amount || 0))}`)
        .join(', ');
    }
    return `${val.length} entries`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val);
    if (entries.length === 0) return '— (Empty)';
    return entries
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(', ');
  }
  return String(val);
}

export function computeRecordDiffs(
  recordType: SyncConflictRecordType,
  localRecord: Record<string, any>,
  remoteRecord: Record<string, any>
): { diffs: ConflictFieldDiff[]; allComparableFields: ConflictFieldDiff[] } {
  const allKeys = Array.from(
    new Set([
      ...Object.keys(localRecord || {}),
      ...Object.keys(remoteRecord || {}),
    ])
  ).filter((k) => !IGNORED_DIFF_KEYS.has(k));

  const diffs: ConflictFieldDiff[] = [];
  const allComparableFields: ConflictFieldDiff[] = [];

  for (const key of allKeys) {
    if (isKeyRedundantAliasOrDefault(recordType, key, localRecord, remoteRecord)) {
      continue;
    }

    let localVal = localRecord?.[key];
    let remoteVal = remoteRecord?.[key];

    // Cloud sync intentionally strips >12KB base64 images before uploading; preserve non-empty image without triggering a false conflict
    if (recordType === 'product' && key === 'imageUrl') {
      const localImg = typeof localVal === 'string' ? localVal.trim() : '';
      const remoteImg = typeof remoteVal === 'string' ? remoteVal.trim() : '';
      if (localImg && !remoteImg) {
        remoteVal = localVal;
      } else if (remoteImg && !localImg) {
        localVal = remoteVal;
      }
    }

    const numLocal =
      typeof localVal === 'number'
        ? localVal
        : NUMERIC_COMPARABLE_KEYS.has(key) && typeof localVal === 'string' && localVal.trim() !== ''
        ? Number(localVal)
        : NaN;
    const numRemote =
      typeof remoteVal === 'number'
        ? remoteVal
        : NUMERIC_COMPARABLE_KEYS.has(key) && typeof remoteVal === 'string' && remoteVal.trim() !== ''
        ? Number(remoteVal)
        : NaN;

    const formattedLocal = formatFieldLabel(key) ? formatConflictValue(key, localVal) : '';
    const formattedRemote = formatConflictValue(key, remoteVal);
    const numericDelta =
      Number.isFinite(numLocal) && Number.isFinite(numRemote)
        ? Math.round((numLocal - numRemote) * 10000) / 10000
        : undefined;

    const entry: ConflictFieldDiff = {
      key,
      label: formatFieldLabel(key),
      localValue: localVal,
      remoteValue: remoteVal,
      formattedLocal,
      formattedRemote,
      numericDelta,
      isCurrency: CURRENCY_KEYS.has(key),
      isCritical: CRITICAL_KEYS.has(key),
    };

    allComparableFields.push(entry);

    if (!deepEqualNormalized(localVal, remoteVal, key)) {
      diffs.push(entry);
    }
  }

  // Sort critical business fields first
  diffs.sort((a, b) => {
    if (Boolean(a.isCritical) !== Boolean(b.isCritical)) {
      return a.isCritical ? -1 : 1;
    }
    return a.label.localeCompare(b.label);
  });

  return { diffs, allComparableFields };
}

export function getRecordDisplayInfo(
  recordType: SyncConflictRecordType,
  record: Record<string, any>
): { label: string; sublabel?: string } {
  if (!record) return { label: 'Unknown Record' };
  switch (recordType) {
    case 'product':
      return {
        label: record.name || 'Unnamed Product',
        sublabel: [record.sku ? `SKU: ${record.sku}` : '', record.category].filter(Boolean).join(' · '),
      };
    case 'customer':
      return {
        label: record.name || 'Unnamed Customer',
        sublabel: record.phone || record.email || undefined,
      };
    case 'supplier':
      return {
        label: record.name || 'Unnamed Supplier',
        sublabel: record.contactPerson || record.phone || undefined,
      };
    case 'transaction':
      return {
        label: record.receiptNumber ? `Receipt #${record.receiptNumber}` : `Sale ${record.id}`,
        sublabel: record.customerName || record.cashierName || undefined,
      };
    case 'expense':
      return {
        label: `${record.category || 'Expense'}: ${record.description || record.id}`,
        sublabel: record.amount !== undefined ? formatMoney(Number(record.amount || 0)) : undefined,
      };
    case 'user':
      return {
        label: record.name || 'Staff Member',
        sublabel: record.role || record.email || undefined,
      };
    default:
      return { label: String(record.id || 'Record') };
  }
}

function buildConflictFingerprint(
  recordType: SyncConflictRecordType,
  recordId: string,
  sharedTimestampMs: number,
  diffs: ConflictFieldDiff[]
): string {
  const sig = diffs
    .map((d) => `${d.key}:${JSON.stringify(stableNormalize(d.localValue))}=>${JSON.stringify(stableNormalize(d.remoteValue))}`)
    .join('|');
  return `${recordType}::${recordId}::${sharedTimestampMs}::${sig}`;
}

export interface MergeWithConflictOptions<T extends { id: string }> {
  recordType: SyncConflictRecordType;
  localRecords: T[];
  incomingRecords: T[];
  deletedIds?: Set<string>;
  pendingMap?: Map<string, T>;
  resolvedFingerprints?: Set<string>;
  sourceLabel?: string;
}

export function mergeRecordsWithConflictDetection<T extends { id: string }>({
  recordType,
  localRecords,
  incomingRecords,
  deletedIds,
  pendingMap,
  resolvedFingerprints,
  sourceLabel = 'Cloud Firestore Sync',
}: MergeWithConflictOptions<T>): { merged: T[]; conflicts: SyncConflict<T>[] } {
  const map = new Map<string, T>();
  const conflicts: SyncConflict<T>[] = [];

  (localRecords || []).forEach((lr) => {
    if (lr && lr.id && !deletedIds?.has(lr.id)) {
      map.set(lr.id, lr);
    }
  });

  if (pendingMap) {
    pendingMap.forEach((pendingItem, id) => {
      if (deletedIds?.has(id)) return;
      const existing = map.get(id);
      if (!existing) {
        map.set(id, pendingItem);
        return;
      }
      const pendingTs = getRecordTimestampInfo(recordType, pendingItem).ms;
      const existingTs = getRecordTimestampInfo(recordType, existing).ms;
      if (pendingTs >= existingTs) {
        map.set(id, enrichRecordFields(pendingItem, existing, recordType));
      }
    });
  }

  (incomingRecords || []).forEach((remoteItem) => {
    if (!remoteItem || !remoteItem.id || deletedIds?.has(remoteItem.id)) return;
    const local = map.get(remoteItem.id);
    if (!local) {
      map.set(remoteItem.id, remoteItem);
      return;
    }

    const localTs = getRecordTimestampInfo(recordType, local);
    const remoteTs = getRecordTimestampInfo(recordType, remoteItem);
    const pendingItem = pendingMap?.get(remoteItem.id);
    const pendingTs = pendingItem ? getRecordTimestampInfo(recordType, pendingItem) : { ms: 0, iso: '' };

    const timeDiffMs = Math.abs(localTs.ms - remoteTs.ms);
    const isExactOrNearTie =
      localTs.ms > 0 &&
      remoteTs.ms > 0 &&
      (localTs.ms === remoteTs.ms || timeDiffMs <= NEAR_MATCH_TIMESTAMP_WINDOW_MS);

    if (isExactOrNearTie) {
      const { diffs, allComparableFields } = computeRecordDiffs(recordType, local, remoteItem);

      // Auto-resolve whenever there are zero substantive diffs OR diffs are purely additive / non-critical metadata
      if (diffs.length === 0 || isDiffSetObviouslyNonConflicting(diffs)) {
        const preferRemote =
          remoteTs.ms > localTs.ms && (!pendingItem || remoteTs.ms > pendingTs.ms);
        const primary = preferRemote ? remoteItem : local;
        const secondary = preferRemote ? local : remoteItem;
        map.set(remoteItem.id, enrichRecordFields(primary, secondary, recordType));
        return;
      }

      // Genuine critical conflict at matching or near-matching timestamps
      const sharedMs = Math.max(localTs.ms, remoteTs.ms);
      const fingerprint = buildConflictFingerprint(
        recordType,
        remoteItem.id,
        sharedMs,
        diffs
      );
      if (!resolvedFingerprints?.has(fingerprint)) {
        const display = getRecordDisplayInfo(recordType, local);
        conflicts.push({
          id: `${recordType}:${remoteItem.id}:${sharedMs}`,
          fingerprint,
          recordType,
          recordId: remoteItem.id,
          recordLabel: display.label,
          recordSublabel: display.sublabel,
          sharedTimestampMs: sharedMs,
          sharedTimestampIso: remoteTs.iso || localTs.iso,
          detectedAt: new Date().toISOString(),
          sourceLabel,
          localRecord: local,
          remoteRecord:
            recordType === 'product' && !(remoteItem as any).imageUrl && (local as any).imageUrl
              ? ({ ...remoteItem, imageUrl: (local as any).imageUrl } as T)
              : remoteItem,
          diffs,
          allComparableFields,
        });
      }

      map.set(remoteItem.id, enrichRecordFields(local, remoteItem, recordType));
      return;
    }

    // Standard timestamp resolution: strictly newer (`>`) wins, never clobbering newer pending writes
    if (remoteTs.ms > localTs.ms && (!pendingItem || remoteTs.ms > pendingTs.ms)) {
      map.set(remoteItem.id, enrichRecordFields(remoteItem, local, recordType));
    } else {
      map.set(remoteItem.id, enrichRecordFields(local, remoteItem, recordType));
    }
  });

  return { merged: Array.from(map.values()), conflicts };
}

/**
 * Merges two local record lists (e.g., in-memory state + localStorage + IndexedDB)
 * preferring strictly newest timestamps while preserving un-deleted records & non-empty metadata.
 * When timestamps tie, `secondaryRecords` (e.g., IndexedDB) fills missing entries/fields without clobbering newer edits.
 */
export function mergeLocalSnapshotsPreferringNewest<T extends { id: string }>(
  recordType: SyncConflictRecordType,
  primaryRecords: T[],
  secondaryRecords: T[],
  options?: {
    deletedIds?: Set<string>;
    pendingMap?: Map<string, T>;
    preferSecondaryOnTie?: boolean;
  }
): T[] {
  const map = new Map<string, T>();
  const deletedIds = options?.deletedIds;
  const preferSecondaryOnTie = Boolean(options?.preferSecondaryOnTie);

  (primaryRecords || []).forEach((item) => {
    if (item && item.id && !deletedIds?.has(item.id)) {
      map.set(item.id, item);
    }
  });

  (secondaryRecords || []).forEach((candidate) => {
    if (!candidate || !candidate.id || deletedIds?.has(candidate.id)) return;
    const existing = map.get(candidate.id);
    if (!existing) {
      map.set(candidate.id, candidate);
      return;
    }
    const existingTs = getRecordTimestampInfo(recordType, existing).ms;
    const candidateTs = getRecordTimestampInfo(recordType, candidate).ms;

    if (candidateTs > existingTs) {
      map.set(candidate.id, enrichRecordFields(candidate, existing, recordType));
    } else if (candidateTs === existingTs && preferSecondaryOnTie) {
      map.set(candidate.id, enrichRecordFields(candidate, existing, recordType));
    } else {
      map.set(candidate.id, enrichRecordFields(existing, candidate, recordType));
    }
  });

  if (options?.pendingMap) {
    options.pendingMap.forEach((pendingItem, id) => {
      if (deletedIds?.has(id)) return;
      const existing = map.get(id);
      if (!existing) {
        map.set(id, pendingItem);
        return;
      }
      const existingTs = getRecordTimestampInfo(recordType, existing).ms;
      const pendingTs = getRecordTimestampInfo(recordType, pendingItem).ms;
      if (pendingTs >= existingTs) {
        map.set(id, enrichRecordFields(pendingItem, existing, recordType));
      }
    });
  }

  return Array.from(map.values());
}

export function formatPreciseTimestamp(isoOrMs: string | number): {
  localFormatted: string;
  utcIso: string;
  epochMs: number;
} {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : parseTimestampMs(isoOrMs);
  if (!ms) {
    return {
      localFormatted: String(isoOrMs || 'Unknown'),
      utcIso: String(isoOrMs || ''),
      epochMs: 0,
    };
  }
  const d = new Date(ms);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  const localFormatted = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
  return {
    localFormatted,
    utcIso: d.toISOString(),
    epochMs: ms,
  };
}

export type AnySyncRecord = Product | Customer | Supplier | Transaction | Expense | User;
