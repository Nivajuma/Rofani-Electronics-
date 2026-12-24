import {
  BadStockRecord,
  CustomerReturnRecord,
  Product,
  PurchaseOrder,
  PurchaseReturnRecord,
  RestockRecord,
  Transaction,
} from '../types';
import { resolveSellerNameFromFields } from './seller';

export interface ProductSaleEntry {
  id: string;
  transactionId: string;
  receiptNumber: string;
  date: string;
  year: number;
  monthIndex: number; // 0-11
  customerName: string;
  cashierName: string;
  staffName: string;
  qtySold: number;
  unitPrice: number;
  unitCost: number;
  totalRevenue: number;
  totalCost: number;
  profit: number;
}

export interface ProductInEntry {
  id: string;
  date: string;
  year: number;
  monthIndex: number;
  ref: string;
  source: 'Direct Purchase' | 'Purchase Order' | 'Restock';
  supplierName: string;
  qtyAdded: number;
  unitCost: number;
  totalCost: number;
  actor: string;
  notes?: string;
}

export interface ProductBadEntry {
  id: string;
  date: string;
  year: number;
  monthIndex: number;
  ref: string;
  source: 'Bad Stock' | 'Customer Return (Damaged)' | 'Supplier Return';
  reason: string;
  qty: number;
  unitCost: number;
  totalLoss: number;
  actor: string;
  notes?: string;
}

export interface MonthlySalesPoint {
  month: string;
  monthIndex: number;
  qtySold: number;
  revenue: number;
  profit: number;
}

export interface ProductMovementSummary {
  inQty: number;
  outQty: number;
  badQty: number;
  balance: number;
}

export interface ProductHistoryAnalysisData {
  availableStock: number;
  availableYears: number[];
  yearSales: ProductSaleEntry[];
  yearIns: ProductInEntry[];
  yearBads: ProductBadEntry[];
  totalInQty: number;
  totalInCost: number;
  totalSoldQty: number;
  totalSalesRevenue: number;
  totalSalesProfit: number;
  totalBadQty: number;
  totalBadLoss: number;
  monthlySales: MonthlySalesPoint[];
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseDateSafe(raw?: string): Date | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  // Handle pure YYYY-MM-DD in local time to avoid UTC off-by-one shifts
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const local = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
    return Number.isNaN(local.getTime()) ? null : local;
  }
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function getDateParts(raw?: string): { iso: string; year: number; monthIndex: number; timeMs: number } {
  const dt = parseDateSafe(raw) || new Date();
  return {
    iso: raw || dt.toISOString(),
    year: dt.getFullYear(),
    monthIndex: dt.getMonth(),
    timeMs: dt.getTime(),
  };
}

function matchesProductLine(
  product: Product,
  lineProductId?: string,
  lineSku?: string
): boolean {
  if (!product) return false;
  if (lineProductId && product.id && String(lineProductId) === String(product.id)) return true;
  if (!lineProductId && lineSku && product.sku && String(lineSku).trim() === String(product.sku).trim()) return true;
  return false;
}

export function computeProductMovementMap(
  products: Product[],
  transactions: Transaction[] = [],
  restockRecords: RestockRecord[] = [],
  purchaseOrders: PurchaseOrder[] = [],
  badStockRecords: BadStockRecord[] = [],
  customerReturns: CustomerReturnRecord[] = [],
  purchaseReturns: PurchaseReturnRecord[] = []
): Record<string, ProductMovementSummary> {
  const inByProd = new Map<string, number>();
  const outByProd = new Map<string, number>();
  const badByProd = new Map<string, number>();

  for (const r of Array.isArray(restockRecords) ? restockRecords : []) {
    if (!r?.productId) continue;
    inByProd.set(r.productId, (inByProd.get(r.productId) || 0) + Math.max(0, Number(r.quantityAdded) || 0));
  }

  for (const po of Array.isArray(purchaseOrders) ? purchaseOrders : []) {
    if (!po || po.status !== 'Received') continue;
    for (const item of Array.isArray(po.items) ? po.items : []) {
      if (!item?.productId) continue;
      const qty = Math.max(0, Number(item.quantityReceived || item.quantityOrdered) || 0);
      inByProd.set(item.productId, (inByProd.get(item.productId) || 0) + qty);
    }
  }

  for (const tx of Array.isArray(transactions) ? transactions : []) {
    if (!tx) continue;
    for (const item of Array.isArray(tx.items) ? tx.items : []) {
      const pid = item?.product?.id || (item as any)?.productId;
      if (!pid) continue;
      const qty = Math.max(0, Number(item.quantity) || 0);
      outByProd.set(pid, (outByProd.get(pid) || 0) + qty);
    }
  }

  for (const b of Array.isArray(badStockRecords) ? badStockRecords : []) {
    if (!b?.productId) continue;
    badByProd.set(b.productId, (badByProd.get(b.productId) || 0) + Math.max(0, Number(b.quantity) || 0));
  }

  for (const ret of Array.isArray(customerReturns) ? customerReturns : []) {
    if (!ret) continue;
    for (const item of Array.isArray(ret.items) ? ret.items : []) {
      if (!item?.productId || item.restockCondition !== 'damaged') continue;
      badByProd.set(
        item.productId,
        (badByProd.get(item.productId) || 0) + Math.max(0, Number(item.quantityReturned) || 0)
      );
    }
  }

  for (const pr of Array.isArray(purchaseReturns) ? purchaseReturns : []) {
    if (!pr) continue;
    for (const item of Array.isArray(pr.items) ? pr.items : []) {
      if (!item?.productId) continue;
      badByProd.set(
        item.productId,
        (badByProd.get(item.productId) || 0) + Math.max(0, Number(item.quantityReturned) || 0)
      );
    }
  }

  const map: Record<string, ProductMovementSummary> = {};
  for (const p of Array.isArray(products) ? products : []) {
    if (!p?.id) continue;
    map[p.id] = {
      inQty: inByProd.get(p.id) || 0,
      outQty: outByProd.get(p.id) || 0,
      badQty: badByProd.get(p.id) || 0,
      balance: Number(p.stockQuantity ?? p.stock ?? 0) || 0,
    };
  }
  return map;
}

export function computeProductHistoryAnalysis(params: {
  product: Product;
  selectedYear: number | 'all';
  transactions?: Transaction[];
  restockRecords?: RestockRecord[];
  purchaseOrders?: PurchaseOrder[];
  badStockRecords?: BadStockRecord[];
  customerReturns?: CustomerReturnRecord[];
  purchaseReturns?: PurchaseReturnRecord[];
}): ProductHistoryAnalysisData {
  const {
    product,
    selectedYear,
    transactions = [],
    restockRecords = [],
    purchaseOrders = [],
    badStockRecords = [],
    customerReturns = [],
    purchaseReturns = [],
  } = params;

  const yearSet = new Set<number>([new Date().getFullYear()]);
  const fallbackCost = Number(product.costPrice ?? product.buyingPrice ?? 0) || 0;

  // 1. Collect all Sales (OUT)
  const allSales: (ProductSaleEntry & { _timeMs: number })[] = [];
  for (const tx of Array.isArray(transactions) ? transactions : []) {
    if (!tx) continue;
    const parts = getDateParts(tx.saleDate || tx.date);
    const items = Array.isArray(tx.items) ? tx.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      if (!it) continue;
      const lineProdId = it?.product?.id || (it as any)?.productId;
      const lineSku = it?.product?.sku || (it as any)?.sku;
      if (!matchesProductLine(product, lineProdId, lineSku)) continue;
      const qtySold = Math.max(0, Number(it.quantity) || 0);
      const unitPrice = Number(it.unitPrice ?? product.sellingPrice ?? 0) || 0;
      const unitCost = Number(it.product?.costPrice ?? it.product?.buyingPrice ?? fallbackCost) || 0;
      const totalRevenue = Number(it.total ?? unitPrice * qtySold) || 0;
      const totalCost = unitCost * qtySold;
      yearSet.add(parts.year);
      allSales.push({
        id: `${tx.id || 'tx'}-${idx}`,
        transactionId: tx.id || `tx-${idx}`,
        receiptNumber: tx.receiptNumber || tx.id || `REC-${idx}`,
        date: parts.iso,
        year: parts.year,
        monthIndex: parts.monthIndex,
        customerName: tx.customerName || 'Walk-in Customer',
        cashierName: resolveSellerNameFromFields(tx, 'Store Account'),
        staffName: resolveSellerNameFromFields(tx, 'Store Account'),
        qtySold,
        unitPrice,
        unitCost,
        totalRevenue,
        totalCost,
        profit: totalRevenue - totalCost,
        _timeMs: parts.timeMs,
      });
    }
  }

  // 2. Collect all Stock-Ins (IN: RestockRecords + Received PurchaseOrders/Direct Bills)
  const allIns: (ProductInEntry & { _timeMs: number })[] = [];
  for (const r of Array.isArray(restockRecords) ? restockRecords : []) {
    if (!r || !matchesProductLine(product, r.productId)) continue;
    const parts = getDateParts(r.date);
    const qtyAdded = Math.max(0, Number(r.quantityAdded) || 0);
    const unitCost = Number(r.unitCost ?? fallbackCost) || 0;
    const totalCost = Number(r.totalCost ?? qtyAdded * unitCost) || 0;
    yearSet.add(parts.year);
    allIns.push({
      id: r.id,
      date: parts.iso,
      year: parts.year,
      monthIndex: parts.monthIndex,
      ref: r.batchNo || r.id,
      source: 'Restock',
      supplierName: r.supplierName || 'General Supplier',
      qtyAdded,
      unitCost,
      totalCost,
      actor: r.receivedBy || 'Store Staff',
      notes: r.notes,
      _timeMs: parts.timeMs,
    });
  }

  for (const po of Array.isArray(purchaseOrders) ? purchaseOrders : []) {
    if (!po || po.status !== 'Received') continue;
    const parts = getDateParts(po.receivedAt || po.orderDate || po.createdAt);
    const poItems = Array.isArray(po.items) ? po.items : [];
    for (let idx = 0; idx < poItems.length; idx++) {
      const it = poItems[idx];
      if (!it || !matchesProductLine(product, it.productId, it.sku)) continue;
      const qtyAdded = Math.max(0, Number(it.quantityReceived || it.quantityOrdered) || 0);
      const unitCost = Number(it.unitCost ?? fallbackCost) || 0;
      const totalCost = Number(it.totalCost ?? qtyAdded * unitCost) || 0;
      yearSet.add(parts.year);
      allIns.push({
        id: `${po.id || 'po'}-${idx}`,
        date: parts.iso,
        year: parts.year,
        monthIndex: parts.monthIndex,
        ref: po.billNumber || po.poNumber || po.id || `PO-${idx}`,
        source: po.recordType === 'bill' ? 'Direct Purchase' : 'Purchase Order',
        supplierName: po.supplierName || 'Walk-in / Cash Supplier',
        qtyAdded,
        unitCost,
        totalCost,
        actor: po.receivedBy || 'Store Admin',
        notes: po.notes,
        _timeMs: parts.timeMs,
      });
    }
  }

  // 3. Collect all Bad Stock / Damaged Returns / Supplier Returns (BAD)
  const allBads: (ProductBadEntry & { _timeMs: number })[] = [];
  for (const b of Array.isArray(badStockRecords) ? badStockRecords : []) {
    if (!b || !matchesProductLine(product, b.productId, b.sku)) continue;
    const parts = getDateParts(b.date);
    const qty = Math.max(0, Number(b.quantity) || 0);
    const unitCost = Number(b.unitCost ?? fallbackCost) || 0;
    const totalLoss = Number(b.totalCostLoss ?? qty * unitCost) || 0;
    yearSet.add(parts.year);
    allBads.push({
      id: b.id || `bad-${allBads.length}`,
      date: parts.iso,
      year: parts.year,
      monthIndex: parts.monthIndex,
      ref: String(b.id || 'BAD').slice(0, 12).toUpperCase(),
      source: 'Bad Stock',
      reason: b.reason || 'Damaged',
      qty,
      unitCost,
      totalLoss,
      actor: b.recordedBy || 'Store Staff',
      notes: b.notes,
      _timeMs: parts.timeMs,
    });
  }

  for (const ret of Array.isArray(customerReturns) ? customerReturns : []) {
    if (!ret) continue;
    const parts = getDateParts(ret.date);
    const retItems = Array.isArray(ret.items) ? ret.items : [];
    for (let idx = 0; idx < retItems.length; idx++) {
      const it = retItems[idx];
      if (!it || !matchesProductLine(product, it.productId, it.sku)) continue;
      if (it.restockCondition !== 'damaged') continue;
      const qty = Math.max(0, Number(it.quantityReturned) || 0);
      const unitCost = fallbackCost || Number(it.unitPrice || 0);
      const totalLoss = Number(it.refundSubtotal ?? qty * unitCost) || 0;
      yearSet.add(parts.year);
      allBads.push({
        id: `${ret.id}-ret-${idx}`,
        date: parts.iso,
        year: parts.year,
        monthIndex: parts.monthIndex,
        ref: ret.creditNoteNumber || ret.returnNumber,
        source: 'Customer Return (Damaged)',
        reason: ret.reason || 'Damaged Return',
        qty,
        unitCost,
        totalLoss,
        actor: ret.processedBy || 'Cashier',
        notes: ret.notes,
        _timeMs: parts.timeMs,
      });
    }
  }

  for (const pr of Array.isArray(purchaseReturns) ? purchaseReturns : []) {
    if (!pr) continue;
    const parts = getDateParts(pr.date);
    const prItems = Array.isArray(pr.items) ? pr.items : [];
    for (let idx = 0; idx < prItems.length; idx++) {
      const it = prItems[idx];
      if (!it || !matchesProductLine(product, it.productId, it.sku)) continue;
      const qty = Math.max(0, Number(it.quantityReturned) || 0);
      const unitCost = Number(it.unitCost ?? fallbackCost) || 0;
      const totalLoss = Number(it.totalAmount ?? qty * unitCost) || 0;
      yearSet.add(parts.year);
      allBads.push({
        id: `${pr.id}-pr-${idx}`,
        date: parts.iso,
        year: parts.year,
        monthIndex: parts.monthIndex,
        ref: pr.debitNoteNumber,
        source: 'Supplier Return',
        reason: pr.reason || 'Returned to Supplier',
        qty,
        unitCost,
        totalLoss,
        actor: pr.recordedBy || 'Store Admin',
        notes: pr.notes,
        _timeMs: parts.timeMs,
      });
    }
  }

  const filterByYear = <T extends { year: number; _timeMs: number }>(rows: T[]): T[] => {
    const filtered = selectedYear === 'all' ? rows : rows.filter((r) => r.year === selectedYear);
    return filtered.sort((a, b) => b._timeMs - a._timeMs);
  };

  const yearSales = filterByYear(allSales);
  const yearIns = filterByYear(allIns);
  const yearBads = filterByYear(allBads);

  const monthlySales: MonthlySalesPoint[] = MONTH_SHORT_NAMES.map((month, monthIndex) => ({
    month,
    monthIndex,
    qtySold: 0,
    revenue: 0,
    profit: 0,
  }));

  for (const s of yearSales) {
    const bucket = monthlySales[s.monthIndex];
    if (bucket) {
      bucket.qtySold += s.qtySold;
      bucket.revenue += s.totalRevenue;
      bucket.profit += s.profit;
    }
  }

  const availableYears = Array.from(yearSet).sort((a, b) => b - a);
  const availableStock = Number(product.stockQuantity ?? product.stock ?? 0) || 0;

  return {
    availableStock,
    availableYears,
    yearSales,
    yearIns,
    yearBads,
    totalInQty: yearIns.reduce((sum, r) => sum + r.qtyAdded, 0),
    totalInCost: yearIns.reduce((sum, r) => sum + r.totalCost, 0),
    totalSoldQty: yearSales.reduce((sum, r) => sum + r.qtySold, 0),
    totalSalesRevenue: yearSales.reduce((sum, r) => sum + r.totalRevenue, 0),
    totalSalesProfit: yearSales.reduce((sum, r) => sum + r.profit, 0),
    totalBadQty: yearBads.reduce((sum, r) => sum + r.qty, 0),
    totalBadLoss: yearBads.reduce((sum, r) => sum + r.totalLoss, 0),
    monthlySales,
  };
}
