import { Product } from '../types';
import { getFromIDB } from './idbStorage';
import { getActiveTenantStoreId, resolveTenantStorageKey, UNAUTHENTICATED_SCOPE_ID } from './tenantScope';
import { normalizeCodeForMatch, normalizeMatchText } from './deduplicate';

export type ReceiptMatchReason =
  | 'Barcode Match'
  | 'SKU Match'
  | 'Exact Name Match'
  | 'Name & Brand Match';

export interface ReceiptCatalogMatch {
  product: Product;
  matchReason: ReceiptMatchReason;
  score: number;
}

export type CostUpdateMode = 'weighted' | 'keep' | 'replace';

export interface RestockOptions {
  costUpdateMode?: CostUpdateMode;
  supplierId?: string;
  receiptRef?: string;
  skipExpense?: boolean;
}

const NOISE_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'new',
  'original',
  'genuine',
  'item',
  'product',
  'piece',
  'pieces',
  'pcs',
  'pc',
  'pack',
  'packs',
  'pkt',
  'box',
  'boxes',
  'unit',
  'units',
  'set',
  'each',
  'qty',
]);

function isMeaningfulCode(raw?: string): string {
  const norm = normalizeCodeForMatch(raw || '');
  if (!norm || norm.length < 3) return '';
  if (/^(n\/?a|none|null|auto|autogen|autosku|unknown|sample|tbd|placeholder|0+)$/i.test(norm)) {
    return '';
  }
  return norm;
}

function tokenizeProductName(raw?: string): string[] {
  const norm = normalizeMatchText(raw || '');
  if (!norm) return [];
  return norm
    .split(' ')
    .map((tok) => tok.trim())
    .filter((tok) => tok.length >= 2 && !NOISE_WORDS.has(tok));
}

function computeNameSimilarity(queryName: string, candidateName: string): number {
  const qNorm = normalizeMatchText(queryName);
  const cNorm = normalizeMatchText(candidateName);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1;

  const qTokens = tokenizeProductName(queryName);
  const cTokens = tokenizeProductName(candidateName);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  const qSet = new Set(qTokens);
  const cSet = new Set(cTokens);
  let overlap = 0;
  qSet.forEach((tok) => {
    if (cSet.has(tok)) {
      overlap += 1;
    } else if (tok.length >= 4) {
      // Partial model/stem match (e.g., "charger" vs "chargers")
      for (const ct of cSet) {
        if (ct.length >= 4 && (ct.startsWith(tok) || tok.startsWith(ct))) {
          overlap += 0.75;
          break;
        }
      }
    }
  });

  const unionSize = qSet.size + cSet.size - overlap;
  const jaccard = unionSize > 0 ? overlap / unionSize : 0;
  const minCoverage = overlap / Math.min(qSet.size, cSet.size);
  // Bonus if first meaningful token (typically brand name) matches exactly
  const brandBonus = qTokens[0] === cTokens[0] && qTokens[0].length >= 3 ? 0.14 : 0;
  // Containment bonus when a concise receipt abbreviation matches the full catalog name
  const containmentBonus =
    qNorm.length >= 5 && cNorm.length >= 5 && (cNorm.includes(qNorm) || qNorm.includes(cNorm))
      ? 0.15
      : 0;

  return Math.min(0.95, jaccard * 0.55 + minCoverage * 0.45 + brandBonus + containmentBonus);
}

/**
 * Matches a single extracted receipt line item against locally cached catalog products
 * (zero Firestore reads). Precedence: exact QR/barcode -> exact SKU -> exact normalized name
 * -> high-confidence name/brand similarity.
 */
export function matchReceiptLineToProduct(
  line: { name?: string; skuHint?: string; barcode?: string },
  products: Product[]
): ReceiptCatalogMatch | null {
  if (!Array.isArray(products) || products.length === 0) return null;

  const lineBarcode = isMeaningfulCode(line.barcode);
  const lineSku = isMeaningfulCode(line.skuHint);
  const lineName = String(line.name || '').trim();
  const normLineName = normalizeMatchText(lineName);

  // 1. Exact QR / Barcode match (also check skuHint against product barcode in case barcode was printed in SKU column)
  if (lineBarcode || lineSku) {
    for (const p of products) {
      if (!p?.id) continue;
      const prodBarcode = isMeaningfulCode(p.barcode);
      if (prodBarcode && ((lineBarcode && prodBarcode === lineBarcode) || (lineSku && prodBarcode === lineSku))) {
        return { product: p, matchReason: 'Barcode Match', score: 1 };
      }
    }
  }

  // 2. Exact SKU match
  if (lineSku || lineBarcode) {
    for (const p of products) {
      if (!p?.id) continue;
      const prodSku = isMeaningfulCode(p.sku);
      if (prodSku && ((lineSku && prodSku === lineSku) || (lineBarcode && prodSku === lineBarcode))) {
        return { product: p, matchReason: 'SKU Match', score: 0.98 };
      }
    }
  }

  // 3. Exact normalized name match
  if (normLineName) {
    for (const p of products) {
      if (!p?.id) continue;
      if (normalizeMatchText(p.name) === normLineName) {
        return { product: p, matchReason: 'Exact Name Match', score: 0.96 };
      }
    }
  }

  // 4. Normalized name / brand similarity match
  if (!normLineName || tokenizeProductName(lineName).length === 0) return null;
  let bestProduct: Product | null = null;
  let bestScore = 0;

  for (const p of products) {
    if (!p?.id || !p.name) continue;
    const score = computeNameSimilarity(lineName, p.name);
    if (score > bestScore) {
      bestScore = score;
      bestProduct = p;
    }
  }

  if (bestProduct && bestScore >= 0.68) {
    return {
      product: bestProduct,
      matchReason: 'Name & Brand Match',
      score: Math.round(bestScore * 100) / 100,
    };
  }

  return null;
}

/**
 * Computes the updated buying price (BP) when restocking an existing catalog item.
 */
export function computeUpdatedBuyingPrice(
  currentStock: number,
  currentCost: number,
  addedQty: number,
  receiptUnitCost: number,
  mode: CostUpdateMode
): number {
  const safeCurrentStock = Math.max(0, Number(currentStock) || 0);
  const safeCurrentCost = Math.max(0, Number(currentCost) || 0);
  const safeAddedQty = Math.max(0, Number(addedQty) || 0);
  const safeReceiptCost = Math.max(0, Number(receiptUnitCost) || 0);

  if (mode === 'keep') {
    return safeCurrentCost > 0 ? Math.round(safeCurrentCost) : Math.round(safeReceiptCost);
  }
  if (mode === 'replace') {
    return safeReceiptCost > 0 ? Math.round(safeReceiptCost) : Math.round(safeCurrentCost);
  }
  // weighted average
  if (safeCurrentStock <= 0 || safeCurrentCost <= 0) {
    return Math.round(safeReceiptCost || safeCurrentCost);
  }
  if (safeAddedQty <= 0 || safeReceiptCost <= 0) {
    return Math.round(safeCurrentCost);
  }
  const weighted =
    (safeCurrentStock * safeCurrentCost + safeAddedQty * safeReceiptCost) /
    (safeCurrentStock + safeAddedQty);
  return Math.round(weighted);
}

/**
 * Reads tenant-scoped cached products from IndexedDB with zero Firestore reads.
 */
export async function loadCachedProductsFromIDB(activeStoreId?: string): Promise<Product[]> {
  try {
    const tenantScope = (getActiveTenantStoreId() || activeStoreId || '').trim();
    if (!tenantScope || tenantScope === UNAUTHENTICATED_SCOPE_ID) return [];

    const primary = await getFromIDB(resolveTenantStorageKey('retail_pos_products', tenantScope));
    if (Array.isArray(primary) && primary.length > 0) {
      return primary as Product[];
    }

    const snap = await getFromIDB(resolveTenantStorageKey('rofani_pos_last_snapshot', tenantScope)).catch(
      () => null
    );
    if (snap && typeof snap === 'object' && Array.isArray((snap as any).products)) {
      return (snap as any).products as Product[];
    }
    return [];
  } catch {
    return [];
  }
}
