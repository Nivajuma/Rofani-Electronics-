import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  Search,
  Trash2,
  PackageX,
  CheckCircle2,
  X,
  ShieldAlert,
} from 'lucide-react';
import { BadStockRecord, BadStockReason, Product, User } from '../../types';
import { useCurrency } from '../../utils/currency';

interface BadStockPanelProps {
  badStockRecords: BadStockRecord[];
  products: Product[];
  currentUser: User;
  canRecordBadStock: boolean;
  canViewStockQty: boolean;
  onAddBadStock: (record: Omit<BadStockRecord, 'id'>) => void;
  onDeleteBadStock?: (recordId: string) => void;
}

const BAD_STOCK_REASONS: BadStockReason[] = [
  'Damaged',
  'Expired',
  'Defective',
  'Lost / Shrinkage',
  'Broken in Transit',
  'Other',
];

export const BadStockPanel: React.FC<BadStockPanelProps> = ({
  badStockRecords,
  products,
  currentUser,
  canRecordBadStock,
  canViewStockQty,
  onAddBadStock,
  onDeleteBadStock,
}) => {
  const { formatMoney } = useCurrency();
  const [searchQuery, setSearchQuery] = useState('');
  const [reasonFilter, setReasonFilter] = useState<'All' | BadStockReason>('All');
  const [showWriteOffForm, setShowWriteOffForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productSearch, setProductSearch] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [reason, setReason] = useState<BadStockReason>('Damaged');
  const [notes, setNotes] = useState<string>('');

  const selectableProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return badStockRecords.filter((rec) => {
      if (reasonFilter !== 'All' && rec.reason !== reasonFilter) return false;
      if (!q) return true;
      return (
        rec.productName.toLowerCase().includes(q) ||
        rec.sku.toLowerCase().includes(q) ||
        rec.reason.toLowerCase().includes(q) ||
        (rec.notes || '').toLowerCase().includes(q) ||
        rec.recordedBy.toLowerCase().includes(q)
      );
    });
  }, [badStockRecords, reasonFilter, searchQuery]);

  const totalUnitsLost = useMemo(
    () => badStockRecords.reduce((sum, r) => sum + Number(r.quantity || 0), 0),
    [badStockRecords]
  );
  const totalLossValue = useMemo(
    () => badStockRecords.reduce((sum, r) => sum + Number(r.totalCostLoss || 0), 0),
    [badStockRecords]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecordBadStock) return;
    if (!selectedProduct) {
      setFormError('Please select a product to write off.');
      return;
    }
    const qtyNum = Math.floor(Number(quantity) || 0);
    if (qtyNum <= 0) {
      setFormError('Quantity must be at least 1.');
      return;
    }
    const available = Number(selectedProduct.stockQuantity ?? selectedProduct.stock ?? 0);
    if (qtyNum > available) {
      setFormError(`Cannot write off ${qtyNum} units — only ${available} ${selectedProduct.unit || 'units'} in stock.`);
      return;
    }
    const unitCost = Number(selectedProduct.costPrice || selectedProduct.buyingPrice || selectedProduct.sellingPrice || 0);
    setFormError('');
    onAddBadStock({
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      sku: selectedProduct.sku,
      category: selectedProduct.category,
      quantity: qtyNum,
      unit: selectedProduct.unit || 'pcs',
      unitCost,
      totalCostLoss: Number((qtyNum * unitCost).toFixed(2)),
      reason,
      notes: notes.trim() || undefined,
      recordedBy: currentUser.name,
      date: new Date().toISOString(),
    });
    setSelectedProductId('');
    setProductSearch('');
    setQuantity('1');
    setReason('Damaged');
    setNotes('');
    setShowWriteOffForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
            <PackageX className="w-5 h-5 text-rose-400" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              Bad, Expired &amp; Damaged Stock
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Write off damaged, expired, or lost inventory so shelf balances and loss values stay accurate.
            </p>
          </div>
        </div>

        {canRecordBadStock ? (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowWriteOffForm((v) => !v);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition cursor-pointer shrink-0 shadow-sm"
          >
            {showWriteOffForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showWriteOffForm ? 'Close Form' : 'Record Bad Stock'}</span>
          </button>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-[11px] text-amber-300 font-semibold inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Role lacks bad-stock write-off permission</span>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Write-Off Entries</div>
          <div className="text-xl font-black text-white font-mono mt-1">{badStockRecords.length}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Units Written Off</div>
          <div className="text-xl font-black text-amber-400 font-mono mt-1">{totalUnitsLost}</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Estimated Stock Loss (Cost)</div>
          <div className="text-xl font-black text-rose-400 font-mono mt-1">
            {formatMoney(totalLossValue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Record Bad Stock Form */}
      {showWriteOffForm && canRecordBadStock && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-rose-500/40 rounded-2xl p-4 sm:p-5 space-y-4 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              <span>Write Off Damaged / Expired Stock</span>
            </div>
            <button
              type="button"
              onClick={() => setShowWriteOffForm(false)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-700/70 text-rose-200 text-xs font-semibold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-slate-300 font-semibold mb-1">Find &amp; Select Product *</label>
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter product list by name or SKU..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white placeholder-slate-500 mb-1.5 focus:outline-none focus:border-rose-500"
              />
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
              >
                <option value="">-- Choose Product --</option>
                {selectableProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                    {canViewStockQty ? ` • Stock: ${p.stockQuantity}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Quantity Lost *</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-rose-500"
              />
              {selectedProduct && (
                <p className="text-[11px] text-slate-400 mt-1 font-mono">
                  Est. Loss: {formatMoney((Number(quantity) || 0) * Number(selectedProduct.costPrice || selectedProduct.buyingPrice || selectedProduct.sellingPrice || 0))}
                </p>
              )}
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Reason *</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as BadStockReason)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
              >
                {BAD_STOCK_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-slate-300 font-semibold mb-1">Notes / Batch Reference</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g. Broken seal on delivery, expired shelf batch)..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowWriteOffForm(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Write-Off &amp; Deduct Stock</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Reason Filter */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search write-offs by product, SKU, reason, or staff..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>
        <select
          value={reasonFilter}
          onChange={(e) => setReasonFilter(e.target.value as 'All' | BadStockReason)}
          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:border-sky-500"
        >
          <option value="All">All Reasons</option>
          {BAD_STOCK_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Records Table */}
      {filteredRecords.length === 0 ? (
        <div className="bg-slate-900 border border-dashed border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <PackageX className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">No bad stock records yet</p>
          <p className="text-xs text-slate-500">
            Damaged, expired, or lost item write-offs will appear in this audit ledger.
          </p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Product</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3 text-center">Qty</th>
                  <th className="p-3 text-right">Loss Value</th>
                  <th className="p-3">Recorded By</th>
                  <th className="p-3">Notes</th>
                  {onDeleteBadStock && canRecordBadStock && <th className="p-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/40">
                    <td className="p-3 font-mono text-slate-400 whitespace-nowrap">
                      {new Date(rec.date).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-white">{rec.productName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{rec.sku}</div>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                        {rec.reason}
                      </span>
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-amber-300">-{rec.quantity}</td>
                    <td className="p-3 text-right font-mono font-bold text-rose-400">
                      {formatMoney(rec.totalCostLoss, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 text-slate-300">{rec.recordedBy}</td>
                    <td className="p-3 text-slate-400 max-w-[200px] truncate" title={rec.notes || ''}>
                      {rec.notes || '-'}
                    </td>
                    {onDeleteBadStock && canRecordBadStock && (
                      <td className="p-3 text-right">
                        {confirmDeleteId === rec.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteBadStock(rec.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/70 text-slate-400 hover:text-rose-400 transition cursor-pointer"
                            title="Delete write-off entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
