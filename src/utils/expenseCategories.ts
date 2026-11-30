import { useEffect, useState, useCallback } from 'react';
import { safeGetJSON, safeSetJSON } from './safeStorage';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Rent',
  'Utilities',
  'Salaries',
  'Transport',
  'Restock',
  'Maintenance',
  'Miscellaneous',
] as const;

export const EXPENSE_CATEGORIES_EVENT = 'rofani:expense-categories-updated';

const EXPENSE_CATEGORIES_KEY_PREFIX = 'rofani_expense_categories_';

export function getExpenseCategoriesStorageKey(storeId?: string): string {
  const cleanStore = (storeId || 'default').trim() || 'default';
  return `${EXPENSE_CATEGORIES_KEY_PREFIX}${cleanStore}`;
}

export function cleanExpenseCategoryName(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 64);
}

export function getExpenseCategoryComparisonKey(name: string): string {
  const cleaned = cleanExpenseCategoryName(name).toLowerCase();
  if (cleaned === 'salaries & wages' || cleaned === 'salaries and wages') {
    return 'salaries';
  }
  return cleaned;
}

export function formatExpenseCategoryLabel(category: string): string {
  const cleaned = cleanExpenseCategoryName(category);
  if (cleaned === 'Salaries') return 'Salaries & Wages';
  return cleaned || 'Miscellaneous';
}

export function isDefaultExpenseCategory(category: string): boolean {
  const key = getExpenseCategoryComparisonKey(category);
  return (DEFAULT_EXPENSE_CATEGORIES as readonly string[]).some(
    (defCat) => getExpenseCategoryComparisonKey(defCat) === key
  );
}

export function normalizeExpenseCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_EXPENSE_CATEGORIES];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const cleaned = cleanExpenseCategoryName(entry);
    if (!cleaned) continue;
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all' || seen.has(compKey)) continue;
    seen.add(compKey);
    // Preserve canonical 'Salaries' identifier if user entered 'Salaries & Wages'
    if (compKey === 'salaries' && cleaned.toLowerCase().includes('salaries')) {
      result.push(cleaned.toLowerCase() === 'salaries' ? 'Salaries' : cleaned);
    } else {
      result.push(cleaned);
    }
  }

  return result.length > 0 ? result : [...DEFAULT_EXPENSE_CATEGORIES];
}

export function mergeWithObservedExpenseCategories(
  managedCategories: string[],
  expenses: { category?: string }[] = []
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const cat of normalizeExpenseCategories(managedCategories)) {
    const compKey = getExpenseCategoryComparisonKey(cat);
    if (!seen.has(compKey)) {
      seen.add(compKey);
      merged.push(cat);
    }
  }

  for (const exp of expenses) {
    const cleaned = cleanExpenseCategoryName(exp?.category || '');
    if (!cleaned) continue;
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all' || seen.has(compKey)) continue;
    seen.add(compKey);
    merged.push(cleaned);
  }

  return merged;
}

export function loadExpenseCategoriesLocal(storeId?: string): string[] {
  const key = getExpenseCategoriesStorageKey(storeId);
  const stored = safeGetJSON<string[] | null>(key, null, (val) => Array.isArray(val));
  if (stored && stored.length > 0) {
    return normalizeExpenseCategories(stored);
  }
  return [...DEFAULT_EXPENSE_CATEGORIES];
}

export function saveExpenseCategoriesLocal(categories: string[], storeId?: string): string[] {
  const normalized = normalizeExpenseCategories(categories);
  const key = getExpenseCategoriesStorageKey(storeId);
  safeSetJSON(key, normalized);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(EXPENSE_CATEGORIES_EVENT, {
        detail: { storeId: (storeId || 'default').trim() || 'default', categories: normalized },
      })
    );
  }
  return normalized;
}

export function useExpenseCategories(storeId?: string): [string[], (next: string[]) => string[]] {
  const resolvedStoreId = (storeId || 'default').trim() || 'default';
  const [categories, setCategories] = useState<string[]>(() =>
    loadExpenseCategoriesLocal(resolvedStoreId)
  );

  useEffect(() => {
    setCategories(loadExpenseCategoriesLocal(resolvedStoreId));
  }, [resolvedStoreId]);

  useEffect(() => {
    const onCategoriesEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ storeId?: string; categories?: string[] }>;
      if (custom?.detail?.storeId && custom.detail.storeId !== resolvedStoreId) return;
      if (Array.isArray(custom?.detail?.categories)) {
        setCategories(normalizeExpenseCategories(custom.detail.categories));
      } else {
        setCategories(loadExpenseCategoriesLocal(resolvedStoreId));
      }
    };
    const onStorageEvent = (ev: StorageEvent) => {
      if (ev.key === getExpenseCategoriesStorageKey(resolvedStoreId)) {
        setCategories(loadExpenseCategoriesLocal(resolvedStoreId));
      }
    };
    window.addEventListener(EXPENSE_CATEGORIES_EVENT, onCategoriesEvent);
    window.addEventListener('storage', onStorageEvent);
    return () => {
      window.removeEventListener(EXPENSE_CATEGORIES_EVENT, onCategoriesEvent);
      window.removeEventListener('storage', onStorageEvent);
    };
  }, [resolvedStoreId]);

  const updateCategories = useCallback(
    (next: string[]) => {
      const saved = saveExpenseCategoriesLocal(next, resolvedStoreId);
      setCategories(saved);
      return saved;
    },
    [resolvedStoreId]
  );

  return [categories, updateCategories];
}

export interface ExpenseCategoryStyle {
  fill: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
}

export const DEFAULT_EXPENSE_CATEGORY_PALETTE: Record<string, ExpenseCategoryStyle> = {
  Rent: { fill: '#3b82f6', badgeBg: 'bg-blue-950/70', badgeText: 'text-blue-300', borderColor: 'border-blue-700/60' },
  Utilities: { fill: '#06b6d4', badgeBg: 'bg-cyan-950/70', badgeText: 'text-cyan-300', borderColor: 'border-cyan-700/60' },
  Salaries: { fill: '#8b5cf6', badgeBg: 'bg-purple-950/70', badgeText: 'text-purple-300', borderColor: 'border-purple-700/60' },
  Transport: { fill: '#f59e0b', badgeBg: 'bg-amber-950/70', badgeText: 'text-amber-300', borderColor: 'border-amber-700/60' },
  Restock: { fill: '#10b981', badgeBg: 'bg-emerald-950/70', badgeText: 'text-emerald-300', borderColor: 'border-emerald-700/60' },
  Maintenance: { fill: '#f97316', badgeBg: 'bg-orange-950/70', badgeText: 'text-orange-300', borderColor: 'border-orange-700/60' },
  Miscellaneous: { fill: '#ec4899', badgeBg: 'bg-pink-950/70', badgeText: 'text-pink-300', borderColor: 'border-pink-700/60' },
};

const CUSTOM_EXPENSE_PALETTES: ExpenseCategoryStyle[] = [
  { fill: '#14b8a6', badgeBg: 'bg-teal-950/70', badgeText: 'text-teal-300', borderColor: 'border-teal-700/60' },
  { fill: '#6366f1', badgeBg: 'bg-indigo-950/70', badgeText: 'text-indigo-300', borderColor: 'border-indigo-700/60' },
  { fill: '#84cc16', badgeBg: 'bg-lime-950/70', badgeText: 'text-lime-300', borderColor: 'border-lime-700/60' },
  { fill: '#eab308', badgeBg: 'bg-yellow-950/70', badgeText: 'text-yellow-300', borderColor: 'border-yellow-700/60' },
  { fill: '#f43f5e', badgeBg: 'bg-rose-950/70', badgeText: 'text-rose-300', borderColor: 'border-rose-700/60' },
  { fill: '#0ea5e9', badgeBg: 'bg-sky-950/70', badgeText: 'text-sky-300', borderColor: 'border-sky-700/60' },
  { fill: '#a855f7', badgeBg: 'bg-violet-950/70', badgeText: 'text-violet-300', borderColor: 'border-violet-700/60' },
  { fill: '#fb7185', badgeBg: 'bg-rose-950/70', badgeText: 'text-rose-200', borderColor: 'border-rose-700/60' },
];

export function getExpenseCategoryStyle(category: string): ExpenseCategoryStyle {
  if (DEFAULT_EXPENSE_CATEGORY_PALETTE[category]) {
    return DEFAULT_EXPENSE_CATEGORY_PALETTE[category];
  }
  const clean = cleanExpenseCategoryName(category);
  if (clean.toLowerCase() === 'salaries & wages' || clean.toLowerCase() === 'salaries') {
    return DEFAULT_EXPENSE_CATEGORY_PALETTE.Salaries;
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % CUSTOM_EXPENSE_PALETTES.length;
  return CUSTOM_EXPENSE_PALETTES[idx];
}
