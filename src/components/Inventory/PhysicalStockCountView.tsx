import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  Scan,
  Save,
  Search,
  X,
  Package,
  Upload,
  Download,
  History,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Product, StockCountItem, StockCountAudit, User } from '../../types';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { BarcodeScannerModal } from '../POS/BarcodeScannerModal';
import { useCurrency } from '../../utils/currency';

interface PhysicalStockCountViewProps {
  products: Product[];
  onApplyStockAdjustment: (updatedProducts: Product[], audit: StockCountAudit) => void;
  currentUser?: User;
  stockAudits?: StockCountAudit[];
  canPerformStockCount?: boolean;
  canViewStockQty?: boolean;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseRowsFromTextOrXml(raw: string, filename: string): string[][] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // SpreadsheetML XML (.xls exported from Excel XML)
  if (trimmed.startsWith('<?xml') || trimmed.includes('<Workbook') || filename.toLowerCase().endsWith('.xml')) {
    try {
      const parser = new DOMParser();
      const xml = parser.parseFromString(trimmed, 'text/xml');
      const rows = Array.from(xml.getElementsByTagName('Row'));
      if (rows.length > 0) {
        return rows.map((rowEl) => {
          const cells = Array.from(rowEl.getElementsByTagName('Cell'));
          return cells.map((cell) => {
            const dataEl = cell.getElementsByTagName('Data')[0];
            return (dataEl?.textContent || cell.textContent || '').trim();
          });
        });
      }
    } catch {
      // Fallback to delimited parsing
    }
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = tabCount >= commaCount && tabCount >= semiCount ? '\t' : semiCount > commaCount ? ';' : ',';
  return lines.map((line) => parseDelimitedLine(line, delimiter));
}

export const PhysicalStockCountView: React.FC<PhysicalStockCountViewProps> = ({
  products,
  onApplyStockAdjustment,
  currentUser,
  stockAudits = [],
  canPerformStockCount = true,
  canViewStockQty = true,
}) => {
  const { formatMoney, symbol, currency } = useCurrency();
  const [activeSubView, setActiveSubView] = useState<'sheet' | 'history'>('sheet');
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showConfirmApplyModal, setShowConfirmApplyModal] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'warning'; message: string } | null>(null);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [confirmVarianceNote, setConfirmVarianceNote] = useState<string>('');
  const fileImportInputRef = useRef<HTMLInputElement>(null);
  const VARIANCE_NOTE_CHIPS = ['Shelf recount', 'Damaged items', 'Shrinkage', 'Unlogged delivery', 'Data entry fix'] as const;

  const [scanNotification, setScanNotification] = useState<{
    productName: string;
    sku: string;
    count: number;
  } | null>(null);

  useEffect(() => {
    if (!scanNotification) return;
    const timer = setTimeout(() => setScanNotification(null), 4000);
    return () => clearTimeout(timer);
  }, [scanNotification]);

  useEffect(() => {
    if (!statusFeedback) return;
    const timer = setTimeout(() => setStatusFeedback(null), 6000);
    return () => clearTimeout(timer);
  }, [statusFeedback]);

  const [counts, setCounts] = useState<Record<string, number | null>>(() => {
    const saved = safeGetJSON<Record<string, number | null> | null>(
      'retail_pos_stocktake_counts',
      null,
      (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val))
    );
    if (saved) return saved;

    const initial: Record<string, number | null> = {};
    products.forEach((p) => {
      initial[p.id] = null;
    });
    return initial;
  });

  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_counts', counts);
  }, [counts]);

  const defaultAuditor = currentUser?.name?.trim() || 'Store Staff';
  const [auditorName, setAuditorName] = useState(() => {
    const saved = safeGetJSON<string>('retail_pos_stocktake_auditor', '', (val) => typeof val === 'string');
    if (saved && saved !== 'Sarah Miller') return saved;
    return defaultAuditor;
  });
  useEffect(() => {
    if (currentUser?.name && (!auditorName || auditorName === 'Sarah Miller' || auditorName === 'Store Staff')) {
      setAuditorName(currentUser.name);
    }
  }, [currentUser?.name]);
  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_auditor', auditorName);
  }, [auditorName]);

  const [auditNotes, setAuditNotes] = useState(() =>
    safeGetJSON<string>('retail_pos_stocktake_notes', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_notes', auditNotes);
  }, [auditNotes]);

  const [filterCategory, setFilterCategory] = useState(() =>
    safeGetJSON<string>('retail_pos_stocktake_category', 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_category', filterCategory);
  }, [filterCategory]);

  const [searchTerm, setSearchTerm] = useState(() =>
    safeGetJSON<string>('retail_pos_stocktake_search', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_search', searchTerm);
  }, [searchTerm]);

  const [showDiscrepanciesOnly, setShowDiscrepanciesOnly] = useState(() =>
    safeGetJSON<boolean>('retail_pos_stocktake_discrepancies_only', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_stocktake_discrepancies_only', showDiscrepanciesOnly);
  }, [showDiscrepanciesOnly]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))),
    [products]
  );

  const handlePhysicalCountChange = (productId: string, val: string) => {
    if (!canPerformStockCount) return;
    if (val.trim() === '') {
      setCounts((prev) => ({
        ...prev,
        [productId]: null,
      }));
      return;
    }
    const cleaned = val.replace(/^0+(?=\d)/, '');
    const qty = parseInt(cleaned, 10);
    setCounts((prev) => ({
      ...prev,
      [productId]: isNaN(qty) ? null : Math.max(0, qty),
    }));
  };

  const handleClearAllToBlank = () => {
    const blank: Record<string, number | null> = {};
    products.forEach((p) => {
      blank[p.id] = null;
    });
    setCounts(blank);
  };

  const handlePrefillSystemStock = () => {
    const prefilled: Record<string, number | null> = {};
    products.forEach((p) => {
      prefilled[p.id] = p.stockQuantity;
    });
    setCounts(prefilled);
  };

  const handleDownloadCsvTemplate = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['SKU', 'Barcode', 'Product Name', 'Category', 'System Stock', 'Physical Count'].join(',');
    const rows = products.map((p) =>
      [
        esc(p.sku),
        esc(p.barcode || ''),
        esc(p.name),
        esc(p.category),
        canViewStockQty ? Number(p.stockQuantity || 0) : '',
        counts[p.id] !== null && counts[p.id] !== undefined ? counts[p.id] : '',
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Stock_Count_Template_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusFeedback({
      type: 'success',
      message: `Downloaded CSV count sheet for ${products.length} products. Fill the "Physical Count" column and import it back.`,
    });
  };

  const handleImportCountFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const rows = parseRowsFromTextOrXml(content, file.name);
      if (rows.length < 2) {
        setStatusFeedback({
          type: 'warning',
          message: 'Imported file is empty or missing a header row. Use the CSV template format.',
        });
        return;
      }

      const headers = rows[0].map((h) => h.trim().toLowerCase());
      const findCol = (candidates: string[], fallbackIdx: number) => {
        const idx = headers.findIndex((h) => candidates.some((c) => h.includes(c)));
        return idx >= 0 ? idx : fallbackIdx;
      };

      const skuIdx = findCol(['sku', 'code', 'id'], 0);
      const barcodeIdx = findCol(['barcode', 'ean', 'upc'], 1);
      const nameIdx = findCol(['product', 'name', 'item'], 2);
      const countIdx = findCol(['physical', 'counted', 'count', 'actual', 'qty'], headers.length - 1);

      const norm = (v?: string) => (v || '').trim().toLowerCase();
      const bySku = new Map<string, Product>();
      const byBarcode = new Map<string, Product>();
      const byName = new Map<string, Product>();
      products.forEach((p) => {
        if (p.sku) bySku.set(norm(p.sku), p);
        if (p.barcode) byBarcode.set(norm(p.barcode), p);
        if (p.name) byName.set(norm(p.name), p);
      });

      const nextCounts: Record<string, number | null> = { ...counts };
      let matched = 0;
      let skipped = 0;

      for (let r = 1; r < rows.length; r++) {
        const cols = rows[r];
        if (!cols || cols.length === 0) continue;
        const rawQty = (cols[countIdx] ?? '').trim();
        if (rawQty === '') continue;
        const qty = Math.max(0, Math.round(Number(rawQty.replace(/,/g, ''))));
        if (isNaN(qty)) {
          skipped++;
          continue;
        }

        const skuVal = norm(cols[skuIdx]);
        const barcodeVal = norm(cols[barcodeIdx]);
        const nameVal = norm(cols[nameIdx]);

        const match =
          (skuVal && bySku.get(skuVal)) ||
          (barcodeVal && byBarcode.get(barcodeVal)) ||
          (nameVal && byName.get(nameVal)) ||
          products.find((p) => norm(p.id) === skuVal);

        if (match) {
          nextCounts[match.id] = qty;
          matched++;
        } else {
          skipped++;
        }
      }

      setCounts(nextCounts);
      setStatusFeedback({
        type: matched > 0 ? 'success' : 'warning',
        message:
          matched > 0
            ? `Imported physical counts for ${matched} product(s)${skipped > 0 ? ` (${skipped} row(s) unmatched)` : ''}. Review variances and click Apply Stock Adjustments.`
            : 'No products matched the imported rows. Verify SKUs, barcodes, or item names match your catalog.',
      });
    };
    reader.readAsText(file);
  };

  const handleScanItem = (scannedCode: string) => {
    if (!canPerformStockCount) return;
    let code = (scannedCode || '').trim();
    if (!code) return;

    if (code.includes('itemAudit=')) {
      try {
        const parsed = new URL(code, window.location.origin);
        const param = parsed.searchParams.get('itemAudit');
        if (param) code = param;
      } catch (_) {}
    }

    const norm = (s?: string) => (s || '').trim().toLowerCase();
    const match = products.find(
      (p) =>
        p.id === code ||
        norm(p.barcode) === norm(code) ||
        norm(p.sku) === norm(code) ||
        norm(p.id) === norm(code)
    );

    if (match) {
      setCounts((prev) => {
        const current = prev[match.id];
        const next = current === null || current === undefined ? 1 : current + 1;
        setScanNotification({
          productName: match.name,
          sku: match.sku,
          count: next,
        });
        return {
          ...prev,
          [match.id]: next,
        };
      });
    } else {
      setScanNotification({
        productName: `Unrecognized Code (${code})`,
        sku: 'N/A',
        count: 0,
      });
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesCategory = filterCategory === 'All' || p.category === filterCategory;
    const query = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.sku.toLowerCase().includes(query) ||
      (p.barcode && p.barcode.toLowerCase().includes(query));

    const rawPhysical = counts[p.id];
    const physical = rawPhysical !== null && rawPhysical !== undefined ? rawPhysical : p.stockQuantity;
    const hasDiscrepancy = rawPhysical !== null && rawPhysical !== undefined && physical !== p.stockQuantity;
    const matchesDiscrepancy = !showDiscrepanciesOnly || hasDiscrepancy;

    return matchesCategory && matchesSearch && matchesDiscrepancy;
  });

  const auditItems: StockCountItem[] = filteredProducts.map((p) => {
    const rawVal = counts[p.id];
    const isCounted = rawVal !== null && rawVal !== undefined;
    const physical = isCounted ? rawVal : p.stockQuantity;
    const variance = isCounted ? physical - p.stockQuantity : 0;
    const varianceCost = Math.round(variance * (p.costPrice || 0));

    return {
      productId: p.id,
      productName: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      systemQuantity: p.stockQuantity,
      physicalQuantity: physical,
      variance,
      varianceCost,
      unit: p.unit,
    };
  });

  const countedAuditItems = auditItems.filter(
    (item) => counts[item.productId] !== null && counts[item.productId] !== undefined
  );
  const totalVarianceCount = countedAuditItems.reduce((sum, item) => sum + Math.abs(item.variance), 0);
  const totalVarianceCost = Math.round(countedAuditItems.reduce((sum, item) => sum + item.varianceCost, 0));

  const hasVariance = totalVarianceCount > 0;
  const effectiveAuditNote = (confirmVarianceNote || auditNotes || '').trim();
  const isConfirmBlockedByNote = hasVariance && effectiveAuditNote.length < 3;

  const executeCommitAudit = () => {
    if (!canPerformStockCount) return;
    if (isConfirmBlockedByNote) return;

    const updatedProducts = products.map((p) => {
      const counted = counts[p.id];
      if (counted !== null && counted !== undefined) {
        return {
          ...p,
          stockQuantity: counted,
          stock: counted,
          updatedAt: new Date().toISOString(),
        };
      }
      return p;
    });

    const itemsToRecord = countedAuditItems.length > 0 ? countedAuditItems : auditItems;
    const auditRecord: StockCountAudit = {
      id: `audit-${Date.now()}`,
      auditDate: new Date().toISOString(),
      auditedBy: auditorName.trim() || defaultAuditor,
      items: itemsToRecord,
      totalVarianceCount,
      totalVarianceCost,
      status: 'Completed',
      notes: effectiveAuditNote || 'Routine physical inventory audit',
    };

    onApplyStockAdjustment(updatedProducts, auditRecord);
    setShowConfirmApplyModal(false);
    setConfirmVarianceNote('');
    setStatusFeedback({
      type: 'success',
      message: `Physical stock counts applied for ${itemsToRecord.length} item(s). Audit saved to store history.`,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-6 py-4 space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl shrink-0">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-base sm:text-lg text-slate-100">Physical Stock Counting (Stocktaking)</h2>
            <p className="text-xs text-slate-400">
              Conduct shelf counts in {currency} ({symbol}), import CSV count sheets, or review past audit history.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveSubView('sheet')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeSubView === 'sheet' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Count Sheet
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeSubView === 'history' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Audit History ({stockAudits.length})</span>
            </button>
          </div>

          {activeSubView === 'sheet' && canPerformStockCount && (
            <button
              type="button"
              onClick={() => {
                setConfirmVarianceNote((auditNotes || '').trim());
                setShowConfirmApplyModal(true);
              }}
              disabled={countedAuditItems.length === 0}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold px-4 py-2 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-600/20 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Apply Stock Adjustments ({countedAuditItems.length})</span>
            </button>
          )}
        </div>
      </div>

      {!canPerformStockCount && (
        <div className="bg-amber-950/50 border border-amber-700/60 rounded-2xl p-3.5 text-xs text-amber-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>View Only: Your staff role does not include physical stock count adjustments.</span>
        </div>
      )}

      {statusFeedback && (
        <div
          className={`rounded-2xl p-3.5 text-xs flex items-center justify-between gap-3 border ${
            statusFeedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
              : 'bg-amber-950/60 border-amber-500/50 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{statusFeedback.message}</span>
          </div>
          <button type="button" onClick={() => setStatusFeedback(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSubView === 'history' ? (
        <div className="space-y-3">
          {stockAudits.length === 0 ? (
            <div className="bg-slate-900 border border-dashed border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <History className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-300">No completed stock count audits yet</p>
              <p className="text-xs text-slate-500">
                Completed physical stock counts will be archived here for this store.
              </p>
            </div>
          ) : (
            [...stockAudits]
              .sort((a, b) => new Date(b.auditDate).getTime() - new Date(a.auditDate).getTime())
              .map((audit) => {
                const isExpanded = expandedAuditId === audit.id;
                return (
                  <div key={audit.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedAuditId(isExpanded ? null : audit.id)}
                      className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">
                            Audit on {new Date(audit.auditDate).toLocaleString()}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {audit.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          Audited by <strong className="text-slate-200">{audit.auditedBy}</strong> •{' '}
                          {audit.items?.length || 0} item(s) • {audit.notes}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <div>
                          <span className="text-slate-400">Variance: </span>
                          <strong className={audit.totalVarianceCount > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                            {audit.totalVarianceCount} units
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Impact: </span>
                          <strong className={audit.totalVarianceCost < 0 ? 'text-rose-400' : 'text-emerald-400'}>
                            {formatMoney(Math.round(audit.totalVarianceCost || 0))}
                          </strong>
                        </div>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                      </div>
                    </button>
                    {isExpanded && audit.items && audit.items.length > 0 && (
                      <div className="border-t border-slate-800 overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[540px]">
                          <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase">
                            <tr>
                              <th className="p-2.5">Product</th>
                              <th className="p-2.5 text-center">System</th>
                              <th className="p-2.5 text-center">Physical</th>
                              <th className="p-2.5 text-center">Variance</th>
                              <th className="p-2.5 text-right">Cost Impact</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70">
                            {audit.items.map((it) => (
                              <tr key={it.productId}>
                                <td className="p-2.5 font-semibold text-slate-200">
                                  {it.productName} <span className="text-[10px] text-slate-500 font-mono">({it.sku})</span>
                                </td>
                                <td className="p-2.5 text-center font-mono text-slate-400">
                                  {canViewStockQty ? it.systemQuantity : 'Hidden'}
                                </td>
                                <td className="p-2.5 text-center font-mono font-bold text-sky-300">{it.physicalQuantity}</td>
                                <td className={`p-2.5 text-center font-mono font-bold ${it.variance < 0 ? 'text-rose-400' : it.variance > 0 ? 'text-emerald-400' : 'text-slate-400'}`}>
                                  {it.variance > 0 ? `+${it.variance}` : it.variance}
                                </td>
                                <td className="p-2.5 text-right font-mono text-slate-300">
                                  {formatMoney(Math.round(it.varianceCost || 0))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
          )}
        </div>
      ) : (
        <>
          {/* Real-time Scanner Feedback Banner */}
          {scanNotification && (
            <div className="bg-emerald-950/90 border border-emerald-500/50 p-3.5 rounded-2xl flex items-center justify-between gap-3 text-emerald-200 text-xs shadow-lg">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-300 shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <span className="font-bold text-white">{scanNotification.productName}</span>{' '}
                  <span className="font-mono text-emerald-300">({scanNotification.sku})</span> — Physical Count incremented to{' '}
                  <strong className="text-white font-mono text-sm underline">{scanNotification.count}</strong> units
                </div>
              </div>
              <button
                onClick={() => setScanNotification(null)}
                className="p-1 hover:bg-emerald-900 rounded-lg text-emerald-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Variance Summary Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
              <div className="text-xs text-slate-400 font-medium">Physical Items Counted</div>
              <div className="text-2xl font-extrabold text-slate-100 font-mono mt-1">
                {countedAuditItems.length}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {filteredProducts.length} items ({filteredProducts.length - countedAuditItems.length} blank)
                </span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
              <div className="text-xs text-slate-400 font-medium">Discrepancy Units Count</div>
              <div className={`text-2xl font-extrabold font-mono mt-1 ${totalVarianceCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {totalVarianceCount} <span className="text-xs font-normal text-slate-500">units mismatch</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
              <div className="text-xs text-slate-400 font-medium">Financial Impact / Variance Cost ({symbol})</div>
              <div className={`text-2xl font-extrabold font-mono mt-1 ${totalVarianceCost < 0 ? 'text-rose-400' : totalVarianceCost > 0 ? 'text-emerald-400' : 'text-slate-200'}`}>
                {formatMoney(Math.round(totalVarianceCost))}
              </div>
            </div>
          </div>

          {/* Search & Filter Controls Bar */}
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-3 text-xs">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search stock items by name, SKU, or QR code..."
                  className="w-full bg-slate-950 border border-slate-800 pl-10 pr-9 py-2.5 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 text-xs font-medium"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canPerformStockCount && (
                  <>
                    <button
                      type="button"
                      id="btn-stocktake-camera-scan"
                      onClick={() => setShowScannerModal(true)}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition cursor-pointer active:scale-95"
                    >
                      <Scan className="w-4 h-4 text-emerald-200" />
                      <span>Scan QR (+1)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileImportInputRef.current?.click()}
                      className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import Count File</span>
                    </button>
                    <input
                      ref={fileImportInputRef}
                      type="file"
                      accept=".csv,.tsv,.txt,.xls,.xml"
                      onChange={handleImportCountFile}
                      className="hidden"
                    />
                  </>
                )}

                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="px-3 py-2 bg-slate-950 hover:bg-slate-800 text-emerald-300 font-semibold rounded-xl border border-slate-800 inline-flex items-center gap-1.5 transition cursor-pointer text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.csv)</span>
                </button>

                {canPerformStockCount && (
                  <>
                    <button
                      type="button"
                      onClick={handleClearAllToBlank}
                      className="px-3 py-2 bg-slate-950 hover:bg-slate-800 text-sky-300 font-semibold rounded-xl border border-slate-800 transition cursor-pointer text-xs"
                    >
                      <span>Clear Blank</span>
                    </button>

                    {canViewStockQty && (
                      <button
                        type="button"
                        onClick={handlePrefillSystemStock}
                        className="px-3 py-2 bg-slate-950 hover:bg-slate-800 text-slate-300 font-semibold rounded-xl border border-slate-800 transition cursor-pointer text-xs"
                      >
                        <span>Prefill System Stock</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowDiscrepanciesOnly(!showDiscrepanciesOnly)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 border cursor-pointer ${
                    showDiscrepanciesOnly
                      ? 'bg-amber-950 border-amber-700 text-amber-300 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <AlertTriangle className={`w-3.5 h-3.5 ${showDiscrepanciesOnly ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{showDiscrepanciesOnly ? 'Discrepancies Only' : 'All Statuses'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
              <div>
                <label className="text-slate-400 block mb-1">Filter Category</label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 px-3 py-2 rounded-xl focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Audited By (Staff Name)</label>
                <input
                  type="text"
                  value={auditorName}
                  onChange={(e) => setAuditorName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 px-3 py-2 rounded-xl focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Audit Notes / Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Monthly stock audit, damage check"
                  value={auditNotes}
                  onChange={(e) => setAuditNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-slate-200 px-3 py-2 rounded-xl focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Audit Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Product &amp; SKU</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5 text-center">System Stock</th>
                    <th className="p-3.5 text-center">Physical Count</th>
                    <th className="p-3.5 text-center">Variance (Units)</th>
                    <th className="p-3.5 text-right">Cost Variance ({symbol})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {auditItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-500">
                        <Search className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                        <p className="font-semibold text-slate-400 text-sm">No matching inventory items found</p>
                      </td>
                    </tr>
                  ) : (
                    auditItems.map((item) => {
                      const rawVal = counts[item.productId];
                      const isCounted = rawVal !== null && rawVal !== undefined;
                      const hasMismatch = isCounted && item.variance !== 0;
                      const prod = products.find((p) => p.id === item.productId);

                      return (
                        <tr
                          key={item.productId}
                          className={`hover:bg-slate-800/50 transition ${hasMismatch ? 'bg-amber-950/10' : ''}`}
                        >
                          <td className="p-3.5">
                            <div className="flex items-center gap-3">
                              {prod?.imageUrl ? (
                                <img
                                  src={prod.imageUrl}
                                  alt={item.productName}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-xl object-cover border border-slate-700 shrink-0 shadow-sm"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-600 shrink-0">
                                  <Package className="w-5 h-5 text-slate-600" />
                                </div>
                              )}
                              <div>
                                <div className="font-bold text-slate-100">{item.productName}</div>
                                <div className="text-[10px] text-slate-400 font-mono">
                                  SKU: {item.sku} | QR: {item.barcode}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="p-3.5 text-sky-400 font-medium">{item.category}</td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-300 text-sm">
                            {canViewStockQty ? `${item.systemQuantity} ${item.unit}` : 'Hidden'}
                          </td>

                          <td className="p-3.5 text-center">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              disabled={!canPerformStockCount}
                              placeholder="Blank"
                              value={rawVal === null || rawVal === undefined ? '' : rawVal}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => handlePhysicalCountChange(item.productId, e.target.value)}
                              className="w-24 bg-slate-950 border border-slate-700 disabled:opacity-50 text-center font-bold font-mono text-sky-400 text-sm py-1.5 rounded-xl focus:outline-none focus:border-sky-500 placeholder-slate-600"
                            />
                          </td>

                          <td className="p-3.5 text-center font-mono font-extrabold text-sm">
                            {!isCounted ? (
                              <span className="text-slate-500 font-normal text-xs italic">Uncounted</span>
                            ) : !canViewStockQty ? (
                              <span className="text-slate-400 font-normal text-xs">Counted</span>
                            ) : item.variance === 0 ? (
                              <span className="text-emerald-400">0 (Matched)</span>
                            ) : item.variance > 0 ? (
                              <span className="text-emerald-400">+{item.variance} (Overage)</span>
                            ) : (
                              <span className="text-rose-400">{item.variance} (Shrinkage)</span>
                            )}
                          </td>

                          <td className="p-3.5 text-right font-mono font-bold text-sm">
                            {!isCounted || !canViewStockQty ? (
                              <span className="text-slate-500">—</span>
                            ) : (
                              <span
                                className={
                                  item.varianceCost < 0
                                    ? 'text-rose-400'
                                    : item.varianceCost > 0
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                                }
                              >
                                {formatMoney(Math.round(item.varianceCost))}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Confirmation Modal (Replaces window.confirm) */}
      {showConfirmApplyModal && (
        <div className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Save className="w-5 h-5" />
                <h3 className="font-extrabold text-sm">Apply Physical Stock Count?</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmApplyModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will update system stock quantities for{' '}
              <strong className="text-white">{countedAuditItems.length}</strong> counted product(s) and save an audit snapshot under{' '}
              <strong className="text-sky-300">{auditorName || defaultAuditor}</strong>.
            </p>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 grid grid-cols-2 gap-2 text-xs font-mono">
              <div>
                <span className="text-slate-400 block text-[10px]">Variance Units</span>
                <strong className="text-amber-400">{totalVarianceCount} units</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Variance Cost Impact</span>
                <strong className={totalVarianceCost < 0 ? 'text-rose-400' : 'text-emerald-400'}>
                  {formatMoney(totalVarianceCost)}
                </strong>
              </div>
            </div>
            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-300">
                Count Note / Reason {hasVariance ? <span className="text-rose-400">* (Required for variance)</span> : <span className="text-slate-500">(Optional)</span>}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VARIANCE_NOTE_CHIPS.map((chip) => {
                  const isActive = confirmVarianceNote.trim() === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setConfirmVarianceNote(chip)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                        isActive
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              <textarea
                rows={2}
                value={confirmVarianceNote}
                onChange={(e) => setConfirmVarianceNote(e.target.value)}
                maxLength={500}
                placeholder={hasVariance ? 'Explain the stock count variance (min 3 characters)...' : 'Optional note for this stock count...'}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              {isConfirmBlockedByNote && (
                <p className="text-[11px] text-amber-400 font-semibold">
                  Enter a reason (at least 3 characters) to apply stock count variance.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmApplyModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeCommitAudit}
                disabled={isConfirmBlockedByNote || !canPerformStockCount}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm &amp; Update Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Barcode / QR Scanner Modal */}
      {showScannerModal && (
        <BarcodeScannerModal
          title="Stocktaking QR Scanner"
          subtitle="Align QR code inside Green Square • Sound & haptic confirmation active"
          mode="stocktake"
          defaultContinuous={true}
          products={products}
          sampleBarcodes={products.slice(0, 8).map((p) => ({ name: p.name, barcode: p.barcode }))}
          onScan={handleScanItem}
          onClose={() => setShowScannerModal(false)}
        />
      )}
    </div>
  );
};
