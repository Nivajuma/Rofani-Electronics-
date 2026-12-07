import { Product, Transaction, Customer, Supplier, Expense, User } from '../types';
import { safeGetJSON, safeSetJSON } from './safeStorage';
import { saveToIDB, getFromIDB } from './idbStorage';
import {
  getActiveTenantStoreId,
  resolveTenantStorageKey,
  readTenantStorageRaw,
  doesStorageKeyBelongToScope,
  isUnauthenticatedScope,
} from './tenantScope';

export interface RecoverableBackup {
  key: string;
  label: string;
  timestamp: number;
  formattedDate: string;
  productsCount: number;
  salesCount: number;
  customersCount: number;
  expensesCount: number;
  data: {
    products?: Product[];
    transactions?: Transaction[];
    sales?: Transaction[];
    customers?: Customer[];
    suppliers?: Supplier[];
    expenses?: Expense[];
    allUsers?: User[];
    staff?: User[];
  };
}

const BACKUP_STORAGE_KEYS = [
  { key: 'rofani_pos_largest_backup', label: 'Protected Master Catalog Backup (Largest recorded inventory)' },
  { key: 'rofani_pos_pre_pull_backup', label: 'Pre-Cloud-Pull Snapshot (Saved right before pulling from cloud)' },
  { key: 'rofani_pos_auto_backup', label: 'Auto-Backup Snapshot' },
  { key: 'rofani_pos_last_snapshot', label: 'Last App Snapshot' },
  { key: 'rofani_pos_pre_import_backup', label: 'Pre-Import Backup' },
  { key: 'retail_pos_products_backup', label: 'Local Products Backup' },
];

/**
 * Inspects browser localStorage to find historical backups belonging ONLY to the active store.
 * Returns backups sorted with highest product count first.
 */
export function findRecoverableBackups(): RecoverableBackup[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];

  const activeScope = getActiveTenantStoreId();
  if (isUnauthenticatedScope(activeScope)) return [];

  const found: RecoverableBackup[] = [];
  const checkedKeys = new Set<string>();

  // Check known backup keys first (strictly scoped to the active tenant)
  for (const item of BACKUP_STORAGE_KEYS) {
    const scopedKey = resolveTenantStorageKey(item.key);
    checkedKeys.add(scopedKey);
    try {
      const raw = readTenantStorageRaw(item.key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed) continue;

      const prods: Product[] =
        parsed.products ||
        (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.sku ? parsed : []) ||
        parsed.data?.products ||
        [];

      const sales: Transaction[] =
        parsed.transactions ||
        parsed.sales ||
        parsed.data?.transactions ||
        parsed.data?.sales ||
        [];

      const custs: Customer[] = parsed.customers || parsed.data?.customers || [];
      const exps: Expense[] = parsed.expenses || parsed.data?.expenses || [];

      const prodsCount =
        prods.length > 0
          ? prods.length
          : typeof parsed.productsCount === 'number'
          ? parsed.productsCount
          : 0;
      const salesCount =
        sales.length > 0
          ? sales.length
          : typeof parsed.salesCount === 'number'
          ? parsed.salesCount
          : 0;
      const customersCount =
        custs.length > 0
          ? custs.length
          : typeof parsed.customersCount === 'number'
          ? parsed.customersCount
          : 0;
      const expensesCount =
        exps.length > 0
          ? exps.length
          : typeof parsed.expensesCount === 'number'
          ? parsed.expensesCount
          : 0;

      if (prodsCount > 0 || salesCount > 0) {
        const ts = parsed.timestamp || parsed.date || Date.now();
        found.push({
          key: item.key,
          label: item.label,
          timestamp: typeof ts === 'number' ? ts : new Date(ts).getTime() || Date.now(),
          formattedDate: new Date(typeof ts === 'number' ? ts : Date.now()).toLocaleString(),
          productsCount: prodsCount,
          salesCount,
          customersCount,
          expensesCount,
          data: {
            products: prods,
            transactions: sales,
            customers: custs,
            suppliers: parsed.suppliers || parsed.data?.suppliers || [],
            expenses: exps,
            allUsers: parsed.allUsers || parsed.staff || parsed.data?.allUsers || [],
          },
        });
      }
    } catch {
      // Ignore unparseable keys
    }
  }

  // Scan localStorage for any other key belonging ONLY to this tenant scope
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || checkedKeys.has(k)) continue;
      if (!doesStorageKeyBelongToScope(k, activeScope)) continue;

      if (k.includes('backup') || k.includes('snapshot') || k.includes('products_archive')) {
        try {
          const raw = localStorage.getItem(k);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (!parsed) continue;

          const prods: Product[] =
            parsed.products ||
            (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.sku ? parsed : []) ||
            [];
          const prodsCount =
            prods.length > 0
              ? prods.length
              : typeof parsed.productsCount === 'number'
              ? parsed.productsCount
              : 0;

          if (prodsCount > 0) {
            found.push({
              key: k,
              label: `LocalStorage Snapshot (${k})`,
              timestamp: parsed.timestamp || Date.now(),
              formattedDate: new Date(parsed.timestamp || Date.now()).toLocaleString(),
              productsCount: prodsCount,
              salesCount:
                (parsed.transactions || parsed.sales || []).length ||
                (typeof parsed.salesCount === 'number' ? parsed.salesCount : 0),
              customersCount:
                (parsed.customers || []).length ||
                (typeof parsed.customersCount === 'number' ? parsed.customersCount : 0),
              expensesCount:
                (parsed.expenses || []).length ||
                (typeof parsed.expensesCount === 'number' ? parsed.expensesCount : 0),
              data: {
                products: prods,
                transactions: parsed.transactions || parsed.sales || [],
                customers: parsed.customers || [],
                expenses: parsed.expenses || [],
              },
            });
          }
        } catch {}
      }
    }
  } catch {}

  found.sort((a, b) => b.productsCount - a.productsCount);
  return found;
}

/**
 * Safely saves to 'rofani_pos_largest_backup' (scoped by active store) only if current products
 * count is greater than or equal to any previously recorded largest backup for that store.
 */
export function protectLargestBackup(
  currentProducts: Product[],
  currentSales: Transaction[],
  currentCustomers: Customer[],
  currentSuppliers: Supplier[],
  currentExpenses: Expense[],
  currentUsers: User[]
): void {
  const totalCurrent =
    (currentProducts?.length || 0) +
    (currentSales?.length || 0) +
    (currentCustomers?.length || 0) +
    (currentExpenses?.length || 0);
  if (totalCurrent === 0) return;

  try {
    const existing = safeGetJSON<any>('rofani_pos_largest_backup', null);
    const zeroResetAt = Number(safeGetJSON<number>('rofani_pos_zero_reset_at', 0) || 0);
    const existingTimestamp = Number(existing?.timestamp || 0);
    const isExistingPreReset = zeroResetAt > 0 && existingTimestamp > 0 && existingTimestamp < zeroResetAt;
    const existingProds = existing?.productsCount || existing?.products?.length || 0;
    const existingSales = existing?.salesCount || existing?.transactions?.length || existing?.sales?.length || 0;
    const curProds = currentProducts?.length || 0;
    const curSales = currentSales?.length || 0;

    if (
      !existing ||
      isExistingPreReset ||
      curProds > existingProds ||
      (curProds === existingProds && curSales >= existingSales)
    ) {
      const payload = {
        timestamp: Date.now(),
        productsCount: curProds,
        salesCount: curSales,
        customersCount: currentCustomers?.length || 0,
        expensesCount: currentExpenses?.length || 0,
        products: currentProducts,
        transactions: currentSales,
        customers: currentCustomers,
        suppliers: currentSuppliers,
        expenses: currentExpenses,
        allUsers: currentUsers,
      };
      try {
        saveToIDB(resolveTenantStorageKey('rofani_pos_largest_backup'), payload);
      } catch {}
      safeSetJSON('rofani_pos_largest_backup', payload);
    }
  } catch (err) {
    console.warn('Could not update protected largest backup:', err);
  }
}

/**
 * Retrieves full backup data by key, checking persistent IndexedDB first, then localStorage.
 */
export async function getBackupDataByKey(key: string): Promise<any> {
  const scopedKey = resolveTenantStorageKey(key);
  try {
    const idbData = await getFromIDB(scopedKey);
    if (idbData && (idbData.products || idbData.transactions || Array.isArray(idbData))) {
      return idbData;
    }
  } catch {}

  try {
    const raw = readTenantStorageRaw(key) || localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}

  return null;
}
