import { Product } from '../types';
import { safeGetJSON, safeSetJSON } from './safeStorage';

export const DISMISSED_ALERT_IDS_KEY = 'rofani_dismissed_alert_ids';
export const STOCK_ALERTS_UPDATED_EVENT = 'rofani:stock-alerts-updated';

export interface StockAlertsSummary {
  alertProducts: Product[];
  activeAlerts: Product[];
  dismissedAlerts: Product[];
  outOfStockCount: number;
  lowStockCount: number;
  activeCount: number;
}

export function getProductStockAlertThreshold(
  product: Pick<Product, 'minStockAlert'>,
  defaultThreshold = 5
): number {
  const fallback = Math.max(0, Number.isFinite(Number(defaultThreshold)) ? Number(defaultThreshold) : 5);
  const raw = product.minStockAlert;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
}

export function isProductStockAlertTriggered(
  product: Pick<Product, 'stockQuantity' | 'stock' | 'minStockAlert'>,
  defaultThreshold = 5
): boolean {
  const qty = Number(product.stockQuantity ?? product.stock ?? 0);
  const safeQty = Number.isFinite(qty) ? qty : 0;
  return safeQty <= getProductStockAlertThreshold(product, defaultThreshold);
}

export function pruneDismissedAlertIds(
  products: Product[],
  dismissedIds: string[],
  defaultThreshold = 5
): string[] {
  if (!Array.isArray(dismissedIds) || dismissedIds.length === 0) return [];
  if (!Array.isArray(products) || products.length === 0) return [];

  const productById = new Map<string, Product>();
  for (const p of products) {
    if (p?.id) productById.set(p.id, p);
  }

  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of dismissedIds) {
    if (typeof id !== 'string' || !id || seen.has(id)) continue;
    const match = productById.get(id);
    if (match && isProductStockAlertTriggered(match, defaultThreshold)) {
      seen.add(id);
      next.push(id);
    }
  }
  return next;
}

export function getActiveStockAlertsSummary(
  products: Product[],
  dismissedIds: string[] = [],
  options?: {
    defaultThreshold?: number;
    enableRestockAlerts?: boolean;
  }
): StockAlertsSummary {
  const defaultThreshold = options?.defaultThreshold ?? 5;
  const enableRestockAlerts = options?.enableRestockAlerts !== false;
  const safeProducts = Array.isArray(products) ? products : [];

  const alertProducts = safeProducts.filter((p) =>
    isProductStockAlertTriggered(p, defaultThreshold)
  );
  const dismissedSet = new Set(Array.isArray(dismissedIds) ? dismissedIds : []);

  const activeAlerts = enableRestockAlerts
    ? alertProducts.filter((p) => !dismissedSet.has(p.id))
    : [];
  const dismissedAlerts = alertProducts.filter((p) => dismissedSet.has(p.id));

  const outOfStockCount = alertProducts.filter((p) => {
    const qty = Number(p.stockQuantity ?? p.stock ?? 0);
    return (Number.isFinite(qty) ? qty : 0) <= 0;
  }).length;
  const lowStockCount = alertProducts.filter((p) => {
    const qty = Number(p.stockQuantity ?? p.stock ?? 0);
    return (Number.isFinite(qty) ? qty : 0) > 0;
  }).length;

  return {
    alertProducts,
    activeAlerts,
    dismissedAlerts,
    outOfStockCount,
    lowStockCount,
    activeCount: activeAlerts.length,
  };
}

export function readStoredDismissedAlertIds(): string[] {
  const stored = safeGetJSON<string[]>(DISMISSED_ALERT_IDS_KEY, []);
  return Array.isArray(stored) ? stored.filter((id) => typeof id === 'string' && id.length > 0) : [];
}

export function writeStoredDismissedAlertIds(ids: string[]): void {
  const deduped = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
  safeSetJSON(DISMISSED_ALERT_IDS_KEY, deduped);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STOCK_ALERTS_UPDATED_EVENT, { detail: { ids: deduped } }));
  }
}
