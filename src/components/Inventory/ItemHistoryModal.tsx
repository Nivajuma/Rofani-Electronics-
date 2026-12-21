import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Download,
  History,
  Layers,
  LineChart as LineChartIcon,
  List as ListIcon,
  Package,
  PlusCircle,
  ShoppingBag,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BadStockRecord,
  CustomerReturnRecord,
  Product,
  PurchaseOrder,
  PurchaseReturnRecord,
  RestockRecord,
  Supplier,
  Transaction,
  User,
} from '../../types';
import { useCurrency } from '../../utils/currency';
import { calculateProfitMargin } from '../../utils/margin';
import { useItemSettings } from '../../utils/itemSettings';
import { computeProductHistoryAnalysis } from '../../utils/productHistory';
import { isShopOwnerRole } from '../../utils/permissions';

export interface ItemHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  restockRecords: RestockRecord[];
  transactions: Transaction[];
  suppliers: Supplier[];
  currentUser: User;
  onAddRestock?: (
    productId: string,
    quantityAdded: number,
    unitCost: number,
    supplierName: string,
    batchNo: string,
    notes: string
  ) => void;
  activeStoreId?: string;
  purchaseOrders?: PurchaseOrder[];
  badStockRecords?: BadStockRecord[];
  customerReturns?: CustomerReturnRecord[];
  purchaseReturns?: PurchaseReturnRecord[];
  storeName?: string;
}

type HistoryTab = 'status' | 'sales' | 'in' | 'bad';
type ChartMode = 'bar' | 'line' | 'list';
type ChartMetric = 'revenue' | 'profit' | 'qtySold';

const DONUT_RADIUS = 54;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function formatShortDate(raw?: string): string {
  if (!raw) return 'N/A';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw).slice(0, 10);
  return dt.toLocaleDateString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatShortTime(raw?: string): string {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const ItemHistoryModal: React.FC<ItemHistoryModalProps> = ({
  isOpen,
  onClose,
  product,
  restockRecords = [],
  transactions = [],
  suppliers = [],
  currentUser,
  onAddRestock,
  activeStoreId,
  purchaseOrders = [],
  badStockRecords = [],
  customerReturns = [],
  purchaseReturns = [],
  storeName = 'Rofani POS',
}) => {
  const { formatMoney, symbol } = useCurrency();
  const isShopOwner = isShopOwnerRole(currentUser);
  const [itemSettings] = useItemSettings(activeStoreId);
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState<number | 'all'>(currentYear);
  const [activeTab, setActiveTab] = useState<HistoryTab>('status');
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [chartMetric, setChartMetric] = useState<ChartMetric>(() =>
    isShopOwner ? 'revenue' : 'qtySold'
  );
  const effectiveChartMetric: ChartMetric = isShopOwner ? chartMetric : 'qtySold';

  // Optional inline Quick Restock state under IN tab
  const [showAddRestockForm, setShowAddRestockForm] = useState(false);
  const [quantityAdded, setQuantityAdded] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen || !product) return;
    setSelectedYear(currentYear);
    setActiveTab('status');
    setShowAddRestockForm(false);
    setQuantityAdded('');
    setUnitCost(product.costPrice ? String(product.costPrice) : '');
    setSupplierName(product.supplierName || '');
    setBatchNo('');
    setNotes('');
  }, [isOpen, product?.id, currentYear]);

  const analysis = useMemo(() => {
    if (!product) return null;
    return computeProductHistoryAnalysis({
      product,
      selectedYear,
      transactions,
      restockRecords,
      purchaseOrders,
      badStockRecords,
      customerReturns,
      purchaseReturns,
    });
  }, [
    product,
    selectedYear,
    transactions,
    restockRecords,
    purchaseOrders,
    badStockRecords,
    customerReturns,
    purchaseReturns,
  ]);

  if (!isOpen || !product || !analysis) return null;

  const yearLabel = selectedYear === 'all' ? 'All Years' : String(selectedYear);
  const marginInfo = calculateProfitMargin(product.costPrice, product.sellingPrice);
  const costPrice = Number(product.costPrice ?? product.buyingPrice ?? 0) || 0;
  const sellingPrice = Number(product.sellingPrice ?? 0) || 0;

  // Donut segments comparing IN, OUT, BAD, BAL
  const donutSegments = [
    { key: 'IN', label: 'IN', value: analysis.totalInQty, color: '#10b981', textClass: 'text-emerald-400' },
    { key: 'OUT', label: 'OUT', value: analysis.totalSoldQty, color: '#38bdf8', textClass: 'text-sky-400' },
    { key: 'BAD', label: 'BAD', value: analysis.totalBadQty, color: '#f43f5e', textClass: 'text-rose-400' },
    { key: 'BAL', label: 'BAL', value: Math.max(0, analysis.availableStock), color: '#f59e0b', textClass: 'text-amber-400' },
  ];
  const donutTotal = donutSegments.reduce((s, seg) => s + seg.value, 0);

  let cumulativeOffset = 0;
  const donutArcs = donutSegments.map((seg) => {
    const length = donutTotal > 0 ? (seg.value / donutTotal) * DONUT_CIRCUMFERENCE : 0;
    const arc = {
      ...seg,
      length,
      offset: -cumulativeOffset,
      percent: donutTotal > 0 ? Math.round((seg.value / donutTotal) * 100) : 0,
    };
    cumulativeOffset += length;
    return arc;
  });

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['Product History & Analysis', product.name, `SKU: ${product.sku}`, `Store: ${storeName}`, `Year: ${yearLabel}`]
        .map(esc)
        .join(','),
      '',
      ['Summary Metric', 'Value'].map(esc).join(','),
      ['Available Balance', `${analysis.availableStock} ${product.unit}`].map(esc).join(','),
      ['Total IN (Qty)', String(analysis.totalInQty)].map(esc).join(','),
      ['Total Sold / OUT (Qty)', String(analysis.totalSoldQty)].map(esc).join(','),
      ['Total BAD / Returns (Qty)', String(analysis.totalBadQty)].map(esc).join(','),
      [`Sales Revenue (${symbol})`, String(analysis.totalSalesRevenue)].map(esc).join(','),
      [`Profit On Sales (${symbol})`, String(analysis.totalSalesProfit)].map(esc).join(','),
      '',
      ['Monthly Sales History', 'Qty Sold', `Revenue (${symbol})`, `Profit (${symbol})`].map(esc).join(','),
      ...analysis.monthlySales.map((m) =>
        [m.month, m.qtySold, m.revenue, m.profit].map(esc).join(',')
      ),
      '',
      ['Date', 'Type', 'Reference', 'Party / Reason', 'Qty', `Unit Price/Cost (${symbol})`, `Total (${symbol})`]
        .map(esc)
        .join(','),
      ...analysis.yearSales.map((s) =>
        [s.date.slice(0, 10), 'SALE', s.receiptNumber, s.customerName, -s.qtySold, s.unitPrice, s.totalRevenue]
          .map(esc)
          .join(',')
      ),
      ...analysis.yearIns.map((r) =>
        [r.date.slice(0, 10), r.source.toUpperCase(), r.ref, r.supplierName, r.qtyAdded, r.unitCost, r.totalCost]
          .map(esc)
          .join(',')
      ),
      ...analysis.yearBads.map((b) =>
        [b.date.slice(0, 10), b.source.toUpperCase(), b.ref, b.reason, -b.qty, b.unitCost, b.totalLoss]
          .map(esc)
          .join(',')
      ),
    ];

    const csv = rows.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = product.name.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'item';
    link.download = `${safeName}_history_${yearLabel.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSubmitRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRestock) return;
    const qty = parseInt(quantityAdded, 10);
    const cost = isShopOwner ? parseFloat(unitCost) : Number(product.costPrice ?? product.buyingPrice ?? 0) || 0;
    if (isNaN(qty) || qty <= 0 || isNaN(cost) || cost < 0) return;

    onAddRestock(
      product.id,
      qty,
      cost,
      supplierName || product.supplierName || 'General Supplier',
      batchNo.trim() || `BATCH-${Date.now().toString().slice(-6)}`,
      notes.trim()
    );
    setQuantityAdded('');
    setBatchNo('');
    setNotes('');
    setShowAddRestockForm(false);
  };

  const scrollInputOnFocus = (e: React.FocusEvent<HTMLElement>) => {
    try {
      e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {}
  };

  const chartSeriesData = analysis.monthlySales.map((m) => ({
    month: m.month,
    value: effectiveChartMetric === 'revenue' ? m.revenue : effectiveChartMetric === 'profit' ? m.profit : m.qtySold,
    revenue: m.revenue,
    profit: m.profit,
    qtySold: m.qtySold,
  }));

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      {/* Top Sticky Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 px-3 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to Items"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {itemSettings.enableProductImages && product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-slate-700 shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 shrink-0">
                <Package className="w-5 h-5" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-white truncate">
                  {product.name}
                </h1>
                <span className="text-xs text-slate-400 shrink-0 hidden sm:inline">· History</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono truncate">
                <span>{product.sku || 'No SKU'}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{product.category || 'General'}</span>
                {isShopOwner && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>BP {formatMoney(costPrice)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400 font-semibold">SP {formatMoney(sellingPrice)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <select
                aria-label="Filter Product History by Year"
                value={String(selectedYear)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedYear(val === 'all' ? 'all' : Number(val));
                }}
                className="min-h-[40px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold rounded-xl pl-3 pr-7 py-2 focus:outline-none focus:border-sky-500 cursor-pointer tabular-nums"
              >
                {analysis.availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
                <option value="all">All Years</option>
              </select>
            </div>

            {isShopOwnerRole(currentUser) && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                title="Export Product History CSV"
              >
                <Download className="w-4 h-4 text-sky-400" />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Top Interactive Summary Tabs */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 sm:px-6 py-2 shrink-0">
        <div className="max-w-6xl mx-auto grid grid-cols-4 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
          {(
            [
              {
                key: 'status',
                label: 'Status / Stats',
                shortLabel: 'Stats',
                countLabel: `${analysis.availableStock}`,
                tone: 'text-sky-400',
              },
              {
                key: 'sales',
                label: 'Sales',
                shortLabel: 'Sales',
                countLabel: `${analysis.totalSoldQty}`,
                tone: 'text-sky-400',
              },
              {
                key: 'in',
                label: 'IN',
                shortLabel: 'IN',
                countLabel: `${analysis.totalInQty}`,
                tone: 'text-emerald-400',
              },
              {
                key: 'bad',
                label: 'Bad',
                shortLabel: 'Bad',
                countLabel: `${analysis.totalBadQty}`,
                tone: 'text-rose-400',
              },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[42px] px-2 sm:px-3 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className={`font-mono tabular-nums text-[11px] ${isActive ? tab.tone : 'text-slate-500'}`}>
                  {tab.countLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Scrollable Content */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 pb-28">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* TAB 1: STATUS / STATS */}
          {activeTab === 'status' && (
            <>
              {/* Availability & Profit Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Available Stock Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-medium text-slate-400">Available Stock Balance</span>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-3xl sm:text-4xl font-extrabold text-white font-mono tabular-nums">
                          {analysis.availableStock}
                        </span>
                        <span className="text-sm text-slate-400 font-medium">{product.unit || 'pcs'}</span>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      Min Alert: {product.minStockAlert || 0}
                    </span>
                  </div>

                  {/* Three Summary Pills Underneath: In, Sold, Bad */}
                  <div className="pt-3 border-t border-slate-800 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('in')}
                      className="min-h-[48px] bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-full px-3 py-2 flex flex-col items-center justify-center transition cursor-pointer"
                    >
                      <span className="text-[11px] text-slate-400 font-medium">In</span>
                      <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">
                        +{analysis.totalInQty}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('sales')}
                      className="min-h-[48px] bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-full px-3 py-2 flex flex-col items-center justify-center transition cursor-pointer"
                    >
                      <span className="text-[11px] text-slate-400 font-medium">Sold</span>
                      <span className="text-sm font-bold text-sky-400 font-mono tabular-nums">
                        {analysis.totalSoldQty}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('bad')}
                      className="min-h-[48px] bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-full px-3 py-2 flex flex-col items-center justify-center transition cursor-pointer"
                    >
                      <span className="text-[11px] text-slate-400 font-medium">Bad</span>
                      <span className="text-sm font-bold text-rose-400 font-mono tabular-nums">
                        {analysis.totalBadQty}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Highlighted Profit On Sales Card (Owner/Admin only) */}
                {isShopOwner && (
                  <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-medium text-emerald-400">
                          Profit On Sales · {yearLabel}
                        </span>
                        <div className="mt-1">
                          <span
                            className={`text-3xl sm:text-4xl font-extrabold font-mono tabular-nums ${
                              analysis.totalSalesProfit < 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {formatMoney(analysis.totalSalesProfit)}
                          </span>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <TrendingUp className="w-5 h-5" />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400 font-mono tabular-nums">
                      <span>
                        Revenue: <strong className="text-slate-100">{formatMoney(analysis.totalSalesRevenue)}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Margin: <strong className="text-sky-400">{marginInfo.marginPercent.toFixed(1)}%</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Receipts: <strong className="text-slate-100">{analysis.yearSales.length}</strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Charts Row: Product Status Donut + Monthly Sales History */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Product Status Donut Chart */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-white">Product Status</h2>
                      <p className="text-xs text-slate-400">IN, OUT, BAD &amp; BAL ({yearLabel})</p>
                    </div>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      Total {donutTotal} {product.unit || 'pcs'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 py-2">
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-label="Product Status Donut Chart">
                        <circle
                          cx="70"
                          cy="70"
                          r={DONUT_RADIUS}
                          fill="transparent"
                          stroke="#1e293b"
                          strokeWidth="18"
                        />
                        {donutTotal > 0 &&
                          donutArcs.map((arc) =>
                            arc.value > 0 ? (
                              <circle
                                key={arc.key}
                                cx="70"
                                cy="70"
                                r={DONUT_RADIUS}
                                fill="transparent"
                                stroke={arc.color}
                                strokeWidth="18"
                                strokeDasharray={`${arc.length} ${DONUT_CIRCUMFERENCE}`}
                                strokeDashoffset={arc.offset}
                                strokeLinecap="butt"
                              />
                            ) : null
                          )}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                        <span className="text-xl font-extrabold text-white font-mono tabular-nums">
                          {analysis.availableStock}
                        </span>
                        <span className="text-[11px] text-slate-400">Available</span>
                      </div>
                    </div>

                    <div className="w-full flex-1 space-y-2.5">
                      {donutArcs.map((arc) => (
                        <div
                          key={arc.key}
                          className="flex items-center justify-between text-xs py-1 border-b border-slate-800/80 last:border-b-0"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: arc.color }}
                              aria-hidden="true"
                            />
                            <span className="font-semibold text-slate-200">{arc.label}</span>
                          </div>
                          <div className="font-mono tabular-nums flex items-center gap-2">
                            <span className={`font-bold ${arc.textClass}`}>{arc.value}</span>
                            <span className="text-slate-500 text-[11px] w-9 text-right">{arc.percent}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Monthly Sales History Chart (Jan - Dec) */}
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-white">Sales History · {yearLabel}</h2>
                      <p className="text-xs text-slate-400">Monthly trend from Jan to Dec</p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        aria-label="Chart Metric"
                        value={effectiveChartMetric}
                        onChange={(e) => setChartMetric(e.target.value as ChartMetric)}
                        className="min-h-[36px] bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold rounded-lg px-2.5 py-1 focus:outline-none focus:border-sky-500 cursor-pointer"
                      >
                        {isShopOwner && <option value="revenue">Sales ({symbol})</option>}
                        {isShopOwner && <option value="profit">Profit ({symbol})</option>}
                        <option value="qtySold">Units Sold</option>
                      </select>

                      <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => setChartMode('bar')}
                          aria-label="Bar Chart View"
                          title="Bar Chart"
                          className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                            chartMode === 'bar'
                              ? 'bg-slate-800 text-sky-400'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Bar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartMode('line')}
                          aria-label="Line Chart View"
                          title="Line Chart"
                          className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                            chartMode === 'line'
                              ? 'bg-slate-800 text-sky-400'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <LineChartIcon className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Line</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartMode('list')}
                          aria-label="Monthly List View"
                          title="List View"
                          className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                            chartMode === 'list'
                              ? 'bg-slate-800 text-sky-400'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <ListIcon className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">List</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {chartMode === 'list' ? (
                    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                      <div className="max-h-64 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-900 text-slate-400 border-b border-slate-800 sticky top-0">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Month</th>
                              <th className="px-3 py-2 font-semibold text-right">Qty</th>
                              {isShopOwner && <th className="px-3 py-2 font-semibold text-right">Sales</th>}
                              {isShopOwner && <th className="px-3 py-2 font-semibold text-right">Profit</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                            {analysis.monthlySales.map((m) => (
                              <tr key={m.month} className="hover:bg-slate-900/60">
                                <td className="px-3 py-2 font-sans font-medium text-slate-200">{m.month}</td>
                                <td className="px-3 py-2 text-right text-slate-300">{m.qtySold}</td>
                                {isShopOwner && (
                                  <td className="px-3 py-2 text-right text-sky-400">{formatMoney(m.revenue)}</td>
                                )}
                                {isShopOwner && (
                                  <td className="px-3 py-2 text-right text-emerald-400 font-semibold">
                                    {formatMoney(m.profit)}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="h-64 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        {chartMode === 'bar' ? (
                          <BarChart data={chartSeriesData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis
                              dataKey="month"
                              stroke="#94a3b8"
                              tick={{ fill: '#94a3b8', fontSize: 11 }}
                              axisLine={{ stroke: '#334155' }}
                              tickLine={false}
                            />
                            <YAxis
                              stroke="#94a3b8"
                              tick={{ fill: '#94a3b8', fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              allowDecimals={false}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0f172a',
                                border: '1px solid #334155',
                                borderRadius: '12px',
                                color: '#f8fafc',
                                fontSize: '12px',
                              }}
                              formatter={(val: any) =>
                                effectiveChartMetric === 'qtySold'
                                  ? [`${Number(val || 0)} ${product.unit || 'pcs'}`, 'Units Sold']
                                  : [formatMoney(Number(val || 0)), effectiveChartMetric === 'profit' ? 'Profit' : 'Sales']
                              }
                            />
                            <Bar
                              dataKey="value"
                              fill={effectiveChartMetric === 'profit' ? '#10b981' : '#38bdf8'}
                              radius={[6, 6, 0, 0]}
                              maxBarSize={28}
                            />
                          </BarChart>
                        ) : (
                          <LineChart data={chartSeriesData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis
                              dataKey="month"
                              stroke="#94a3b8"
                              tick={{ fill: '#94a3b8', fontSize: 11 }}
                              axisLine={{ stroke: '#334155' }}
                              tickLine={false}
                            />
                            <YAxis
                              stroke="#94a3b8"
                              tick={{ fill: '#94a3b8', fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                              allowDecimals={false}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0f172a',
                                border: '1px solid #334155',
                                borderRadius: '12px',
                                color: '#f8fafc',
                                fontSize: '12px',
                              }}
                              formatter={(val: any) =>
                                effectiveChartMetric === 'qtySold'
                                  ? [`${Number(val || 0)} ${product.unit || 'pcs'}`, 'Units Sold']
                                  : [formatMoney(Number(val || 0)), effectiveChartMetric === 'profit' ? 'Profit' : 'Sales']
                              }
                            />
                            <Line
                              type="monotone"
                              dataKey="value"
                              stroke={effectiveChartMetric === 'profit' ? '#10b981' : '#38bdf8'}
                              strokeWidth={2.5}
                              dot={{ r: 3, fill: effectiveChartMetric === 'profit' ? '#10b981' : '#38bdf8' }}
                              activeDot={{ r: 5 }}
                            />
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: SALES DRILL-DOWN */}
          {activeTab === 'sales' && (
            <div className="space-y-4">
              <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-4 grid ${isShopOwner ? 'grid-cols-3' : 'grid-cols-1'} gap-3 text-xs`}>
                <div>
                  <span className="text-slate-400 block">Units Sold ({yearLabel})</span>
                  <strong className="text-base font-bold text-white font-mono tabular-nums">
                    {analysis.totalSoldQty} {product.unit || 'pcs'}
                  </strong>
                </div>
                {isShopOwner && (
                  <>
                    <div>
                      <span className="text-slate-400 block">Sales Total</span>
                      <strong className="text-base font-bold text-sky-400 font-mono tabular-nums">
                        {formatMoney(analysis.totalSalesRevenue)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Profit Earned</span>
                      <strong className="text-base font-bold text-emerald-400 font-mono tabular-nums">
                        {formatMoney(analysis.totalSalesProfit)}
                      </strong>
                    </div>
                  </>
                )}
              </div>

              {analysis.yearSales.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                  <ShoppingBag className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">No sales transactions in {yearLabel}</p>
                  <p className="text-xs text-slate-400">
                    POS receipts containing {product.name} for {yearLabel} will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800">
                  {analysis.yearSales.map((sale) => (
                    <div
                      key={sale.id}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-slate-800/50 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-sky-400">
                            {sale.receiptNumber}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {sale.customerName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>
                            {formatShortDate(sale.date)} {formatShortTime(sale.date)} · {sale.qtySold}{' '}
                            {product.unit || 'pcs'} × {formatMoney(sale.unitPrice)}
                          </span>
                          <span>·</span>
                          <span className="text-sky-300 font-sans font-semibold">
                            Sold by: {sale.staffName || sale.cashierName || 'Store Account'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-bold text-white">
                          {formatMoney(sale.totalRevenue)}
                        </div>
                        {isShopOwner && (
                          <div
                            className={`text-[11px] font-semibold ${
                              sale.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {sale.profit >= 0 ? '+' : ''}
                            {formatMoney(sale.profit)} profit
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: IN (STOCK-INS & RESTOCKS) */}
          {activeTab === 'in' && (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-6">
                  <div>
                    <span className="text-slate-400 block">Total Stock-In ({yearLabel})</span>
                    <strong className="text-base font-bold text-emerald-400 font-mono tabular-nums">
                      +{analysis.totalInQty} {product.unit || 'pcs'}
                    </strong>
                  </div>
                  {isShopOwner && (
                    <div>
                      <span className="text-slate-400 block">Total Purchase Cost</span>
                      <strong className="text-base font-bold text-white font-mono tabular-nums">
                        {formatMoney(analysis.totalInCost)}
                      </strong>
                    </div>
                  )}
                </div>

                {onAddRestock && (
                  <button
                    type="button"
                    onClick={() => setShowAddRestockForm((prev) => !prev)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{showAddRestockForm ? 'Close Form' : 'Quick Restock'}</span>
                  </button>
                )}
              </div>

              {showAddRestockForm && onAddRestock && (
                <form
                  onSubmit={handleSubmitRestock}
                  className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                      <ArrowDownLeft className="w-4 h-4" /> Log Direct Restock
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddRestockForm(false)}
                      className="text-slate-400 hover:text-white p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className={`grid grid-cols-1 ${isShopOwner ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                    <div>
                      <label className="block text-slate-400 mb-1">Quantity Added *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="0"
                        value={quantityAdded}
                        onFocus={scrollInputOnFocus}
                        onChange={(e) => setQuantityAdded(e.target.value.replace(/^0+(?=\d)/, ''))}
                        className="w-full min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    {isShopOwner && (
                      <div>
                        <label className="block text-slate-400 mb-1">Unit Cost ({symbol}) *</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          placeholder="0"
                          value={unitCost}
                          onFocus={scrollInputOnFocus}
                          onChange={(e) => setUnitCost(e.target.value)}
                          className="w-full min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-slate-400 mb-1">Supplier</label>
                      <select
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="">General Supplier</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">Batch / Bill Reference</label>
                      <input
                        type="text"
                        placeholder="e.g. BILL-2026-01"
                        value={batchNo}
                        onFocus={scrollInputOnFocus}
                        onChange={(e) => setBatchNo(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Notes</label>
                      <input
                        type="text"
                        placeholder="Optional delivery note"
                        value={notes}
                        onFocus={scrollInputOnFocus}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddRestockForm(false)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                    >
                      Save Stock-In
                    </button>
                  </div>
                </form>
              )}

              {analysis.yearIns.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                  <Layers className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">No stock-in records in {yearLabel}</p>
                  <p className="text-xs text-slate-400">
                    Direct supplier purchases, received purchase orders, and restock batches for {product.name} will appear here.
                  </p>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800">
                  {analysis.yearIns.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-slate-800/50 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-emerald-400">
                            {entry.ref}
                          </span>
                          <span className="text-xs text-slate-500">·</span>
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {entry.supplierName}
                          </span>
                          <span className="text-[11px] text-slate-400">· {entry.source}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {formatShortDate(entry.date)} {formatShortTime(entry.date)} · +{entry.qtyAdded}{' '}
                          {product.unit || 'pcs'}
                          {isShopOwner ? ` × ${formatMoney(entry.unitCost)}` : ''}
                        </div>
                        {entry.notes && (
                          <p className="text-[11px] text-slate-500 truncate">{entry.notes}</p>
                        )}
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-bold text-emerald-400">
                          +{entry.qtyAdded} {product.unit || 'pcs'}
                        </div>
                        {isShopOwner && (
                          <div className="text-xs text-slate-300">
                            {formatMoney(entry.totalCost)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BAD (DAMAGED & RETURNS) */}
          {activeTab === 'bad' && (
            <div className="space-y-4">
              <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-4 grid ${isShopOwner ? 'grid-cols-2' : 'grid-cols-1'} gap-3 text-xs`}>
                <div>
                  <span className="text-slate-400 block">Damaged / Returned Qty ({yearLabel})</span>
                  <strong className="text-base font-bold text-rose-400 font-mono tabular-nums">
                    {analysis.totalBadQty} {product.unit || 'pcs'}
                  </strong>
                </div>
                {isShopOwner && (
                  <div>
                    <span className="text-slate-400 block">Total Cost / Value Impact</span>
                    <strong className="text-base font-bold text-white font-mono tabular-nums">
                      {formatMoney(analysis.totalBadLoss)}
                    </strong>
                  </div>
                )}
              </div>

              {analysis.yearBads.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                  <AlertTriangle className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-200">No damaged or return entries in {yearLabel}</p>
                  <p className="text-xs text-slate-400">
                    Bad stock write-offs, damaged customer returns, and supplier debit notes for {product.name} will appear here.
                  </p>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800">
                  {analysis.yearBads.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-slate-800/50 transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs text-rose-400">
                            {entry.ref}
                          </span>
                          <span className="text-xs text-slate-500">·</span>
                          <span className="text-xs font-medium text-slate-200">
                            {entry.reason}
                          </span>
                          <span className="text-[11px] text-slate-400">· {entry.source}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {formatShortDate(entry.date)} {formatShortTime(entry.date)} · {entry.qty}{' '}
                          {product.unit || 'pcs'}
                          {isShopOwner ? ` × ${formatMoney(entry.unitCost)}` : ''}
                        </div>
                        {entry.notes && (
                          <p className="text-[11px] text-slate-500 truncate">{entry.notes}</p>
                        )}
                      </div>

                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-sm font-bold text-rose-400">
                          -{entry.qty} {product.unit || 'pcs'}
                        </div>
                        {isShopOwner && (
                          <div className="text-xs text-slate-300">
                            {formatMoney(entry.totalLoss)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
