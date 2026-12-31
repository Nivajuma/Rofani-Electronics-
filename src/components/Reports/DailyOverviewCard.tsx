import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  RefreshCw,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ChevronRight,
  AlertTriangle,
  PackageX,
  Wallet,
  Lock,
} from 'lucide-react';
import { Transaction, Product, Expense, CashTransaction } from '../../types';
import { useCurrency } from '../../utils/currency';
import { getTransactionLocalDateKey } from '../../utils/dateHelpers';
import { computeCashInHandSummary, getCashInHand } from '../../utils/cashInHand';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';

interface DailyOverviewCardProps {
  transactions: Transaction[];
  products: Product[];
  expenses: Expense[];
  cashTransactions?: CashTransaction[];
  onDrillToReport?: (
    reportId: string,
    datePreset?: 'today' | 'yesterday' | 'week' | 'month' | 'custom',
    metricDetail?: 'revenue' | 'profit' | 'discounts' | 'netprofit'
  ) => void;
  onNavigateToInventory?: (filter: 'all' | 'low_stock' | 'out_of_stock') => void;
  onOpenCashInHand?: () => void;
  canViewProfit?: boolean;
  canViewTotalSales?: boolean;
  canViewSalesTrend?: boolean;
  canViewCashBalance?: boolean;
  canExportReports?: boolean;
  onRequestOwnerUnlock?: () => void;
  syncError?: string | null;
  onRetrySync?: () => void;
}

interface DailyTrendPoint {
  dateKey: string;
  dateLabel: string;
  sales: number;
  netProfit: number;
  turnoverRate: number;
  txCount: number;
  units: number;
}

function getLocalDateKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return String(input || '').slice(0, 10);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DailyOverviewCard: React.FC<DailyOverviewCardProps> = ({
  transactions,
  products,
  expenses,
  cashTransactions = [],
  onDrillToReport,
  onNavigateToInventory,
  onOpenCashInHand,
  canViewProfit = true,
  canViewTotalSales = true,
  canViewSalesTrend,
  canViewCashBalance,
  canExportReports = true,
  onRequestOwnerUnlock,
  syncError = null,
  onRetrySync,
}) => {
  const effectiveCanViewSalesTrend = canViewSalesTrend ?? canViewTotalSales;
  const effectiveCanViewCashBalance = canViewCashBalance ?? canViewProfit;
  const { symbol, formatMoney } = useCurrency();
  const [trendWindowDays, setTrendWindowDays] = useState<7 | 14 | 30>(14);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();

  const analytics = useMemo(() => {
    const now = new Date();
    const todayKey = getLocalDateKey(now);
    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(now.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yesterdayDate);

    // Inventory base value & stock units + stock alerts
    let totalInventoryCostValue = 0;
    let totalStockUnits = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    products.forEach((p) => {
      const qty = Math.max(0, p.stockQuantity ?? p.stock ?? 0);
      const minAlert = p.minStockAlert ?? 5;
      const unitCost = Math.max(0, p.costPrice ?? p.buyingPrice ?? 0);
      totalStockUnits += qty;
      totalInventoryCostValue += unitCost * qty;
      if (qty <= 0) {
        outOfStockCount += 1;
      } else if (qty <= minAlert) {
        lowStockCount += 1;
      }
    });

    // Aggregate transactions & expenses by local YYYY-MM-DD key
    const txByDay = new Map<
      string,
      { sales: number; cogs: number; units: number; txCount: number }
    >();

    transactions.forEach((tx) => {
      const key = getTransactionLocalDateKey(tx) || getLocalDateKey(tx.date);
      const prev = txByDay.get(key) || { sales: 0, cogs: 0, units: 0, txCount: 0 };
      let txCogs = 0;
      let txUnits = 0;
      (tx.items || []).forEach((it) => {
        const unitCost = Number(it.product?.costPrice ?? it.product?.buyingPrice ?? 0) || 0;
        const qty = Number(it.quantity || 0);
        const freeQty = Number(it.freeQuantity || 0);
        txCogs += unitCost * (qty + freeQty);
        txUnits += qty;
      });
      const txTotal = Number(tx.grandTotal ?? tx.total ?? 0) || 0;
      txByDay.set(key, {
        sales: prev.sales + txTotal,
        cogs: prev.cogs + txCogs,
        units: prev.units + txUnits,
        txCount: prev.txCount + 1,
      });
    });

    const expensesByDay = new Map<string, number>();
    expenses.forEach((exp) => {
      const key = getLocalDateKey(exp.date);
      expensesByDay.set(key, (expensesByDay.get(key) || 0) + (exp.amount || 0));
    });

    // Today's exact metrics
    const todayBucket = txByDay.get(todayKey) || { sales: 0, cogs: 0, units: 0, txCount: 0 };
    const yesterdayBucket = txByDay.get(yesterdayKey) || {
      sales: 0,
      cogs: 0,
      units: 0,
      txCount: 0,
    };

    const todaySales = todayBucket.sales;
    const yesterdaySales = yesterdayBucket.sales;
    const todayCogs = todayBucket.cogs;
    const todayUnitsSold = todayBucket.units;
    const todayTxCount = todayBucket.txCount;

    const todayExpensesTotal = expensesByDay.get(todayKey) || 0;
    const todayGrossProfit = todaySales - todayCogs;
    const todayKraTot = todaySales * 0.015;
    const todayNetProfit =
      todaySales === 0 ? 0 : todayGrossProfit - todayExpensesTotal - todayKraTot;
    const netMarginPct = todaySales > 0 ? (todayNetProfit / todaySales) * 100 : 0;

    const turnoverRate =
      totalInventoryCostValue > 0
        ? todayCogs / totalInventoryCostValue
        : totalStockUnits > 0
        ? todayUnitsSold / totalStockUnits
        : 0;
    const turnoverPct = turnoverRate * 100;

    const salesDeltaPct =
      yesterdaySales > 0 ? ((todaySales - yesterdaySales) / yesterdaySales) * 100 : null;

    // Multi-day daily trend series ending today
    const dailyTrendData: DailyTrendPoint[] = [];
    for (let offset = trendWindowDays - 1; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const key = getLocalDateKey(d);
      const bucket = txByDay.get(key) || { sales: 0, cogs: 0, units: 0, txCount: 0 };
      const dayExpenses = expensesByDay.get(key) || 0;
      const dayKra = bucket.sales * 0.015;
      const dayNetProfit =
        bucket.sales === 0 ? 0 : bucket.sales - bucket.cogs - dayExpenses - dayKra;
      const dayTurnover =
        totalInventoryCostValue > 0
          ? bucket.cogs / totalInventoryCostValue
          : totalStockUnits > 0
          ? bucket.units / totalStockUnits
          : 0;

      dailyTrendData.push({
        dateKey: key,
        dateLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        sales: Math.round(bucket.sales),
        netProfit: Math.round(dayNetProfit),
        turnoverRate: Number(dayTurnover.toFixed(4)),
        txCount: bucket.txCount,
        units: bucket.units,
      });
    }

    const periodTotalSales = dailyTrendData.reduce((s, pt) => s + pt.sales, 0);
    const periodAvgDailySales =
      dailyTrendData.length > 0 ? periodTotalSales / dailyTrendData.length : 0;
    const peakDay = dailyTrendData.reduce<DailyTrendPoint | null>(
      (best, cur) => (!best || cur.sales > best.sales ? cur : best),
      null
    );

    const formattedDate = now.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const cashInHandSummary = computeCashInHandSummary({
      transactions,
      expenses,
      cashTransactions,
      summaryBaseline: null,
    });
    const currentCashBalance = getCashInHand({
      openingCash: 0,
      transactions,
      expenses,
      cashTransactions,
    });

    return {
      formattedDate,
      todaySales,
      todayTxCount,
      todayUnitsSold,
      todayNetProfit,
      netMarginPct,
      todayExpensesTotal,
      turnoverRate,
      turnoverPct,
      totalStockUnits,
      lowStockCount,
      outOfStockCount,
      salesDeltaPct,
      dailyTrendData,
      periodTotalSales,
      periodAvgDailySales,
      peakDay,
      currentCashBalance,
      totalCashInflows: cashInHandSummary.totalCashInflows,
      bankTransfersTotal: cashInHandSummary.bankTransfersTotal,
    };
  }, [transactions, products, expenses, cashTransactions, trendWindowDays]);

  const profitIsNegative = analytics.todayNetProfit < 0;
  const chartResetKey = `${trendWindowDays}-${analytics.dailyTrendData.length}-${analytics.todayTxCount}-${analytics.totalStockUnits}-${Math.round(analytics.periodTotalSales)}`;

  const handleExportOverviewCsv = () =>
    runLockedAction('excel', () => {
      const canExportSales = canViewTotalSales && effectiveCanViewSalesTrend;
      const headers = canViewProfit && canExportSales
        ? ['Date', 'Label', `Sales (${symbol})`, `Net Profit (${symbol})`, 'Transactions', 'Units Sold', 'Turnover Rate']
        : canExportSales
        ? ['Date', 'Label', `Sales (${symbol})`, 'Transactions', 'Units Sold', 'Turnover Rate']
        : ['Date', 'Label', 'Transactions', 'Units Sold'];
      const rows = analytics.dailyTrendData.map((pt) =>
        canViewProfit && canExportSales
          ? [
              pt.dateKey,
              pt.dateLabel,
              Number(pt.sales || 0).toFixed(2),
              Number(pt.netProfit || 0).toFixed(2),
              Number(pt.txCount || 0),
              Number(pt.units || 0),
              `${(Number(pt.turnoverRate || 0) * 100).toFixed(2)}%`,
            ]
          : canExportSales
          ? [
              pt.dateKey,
              pt.dateLabel,
              Number(pt.sales || 0).toFixed(2),
              Number(pt.txCount || 0),
              Number(pt.units || 0),
              `${(Number(pt.turnoverRate || 0) * 100).toFixed(2)}%`,
            ]
          : [
              pt.dateKey,
              pt.dateLabel,
              Number(pt.txCount || 0),
              Number(pt.units || 0),
            ]
      );
      const csv = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      downloadBlobFile(csv, `Daily_Overview_${trendWindowDays}D_${new Date().toISOString().slice(0, 10)}.csv`);
    });

  const handleExportOverviewPdf = () =>
    runLockedAction('pdf', () => {
      const canExportSales = canViewTotalSales && effectiveCanViewSalesTrend;
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 26, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(
        canViewProfit && canExportSales
          ? `DAILY OVERVIEW & PROFIT SUMMARY (${trendWindowDays}D)`
          : `DAILY OVERVIEW SUMMARY (${trendWindowDays}D)`,
        14,
        12
      );
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text(
        canViewProfit && canExportSales
          ? `Today Sales: ${formatMoney(Number(analytics.todaySales || 0))} | Net Profit: ${formatMoney(Number(analytics.todayNetProfit || 0))} | Expenses: ${formatMoney(Number(analytics.todayExpensesTotal || 0))}`
          : canExportSales
          ? `Today Sales: ${formatMoney(Number(analytics.todaySales || 0))} | Expenses: ${formatMoney(Number(analytics.todayExpensesTotal || 0))}`
          : `Today Receipts: ${analytics.todayTxCount} | Units Sold: ${analytics.todayUnitsSold}`,
        14,
        20
      );

      autoTable(doc, {
        startY: 32,
        head:
          canViewProfit && canExportSales
            ? [['Date', 'Sales', 'Net Profit', 'Receipts', 'Units', 'Turnover %']]
            : canExportSales
            ? [['Date', 'Sales', 'Receipts', 'Units', 'Turnover %']]
            : [['Date', 'Receipts', 'Units']],
        body: analytics.dailyTrendData.map((pt) =>
          canViewProfit && canExportSales
            ? [
                pt.dateKey,
                formatMoney(Number(pt.sales || 0)),
                formatMoney(Number(pt.netProfit || 0)),
                String(Number(pt.txCount || 0)),
                String(Number(pt.units || 0)),
                `${(Number(pt.turnoverRate || 0) * 100).toFixed(2)}%`,
              ]
            : canExportSales
            ? [
                pt.dateKey,
                formatMoney(Number(pt.sales || 0)),
                String(Number(pt.txCount || 0)),
                String(Number(pt.units || 0)),
                `${(Number(pt.turnoverRate || 0) * 100).toFixed(2)}%`,
              ]
            : [
                pt.dateKey,
                String(Number(pt.txCount || 0)),
                String(Number(pt.units || 0)),
              ]
        ),
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 2.5 },
      });
      doc.save(`Daily_Overview_${trendWindowDays}D_${new Date().toISOString().slice(0, 10)}.pdf`);
    });

  const handleShareOverview = () =>
    runLockedAction('share', async () => {
      const canExportSales = canViewTotalSales && effectiveCanViewSalesTrend;
      const salesSummary = canViewTotalSales
        ? `${effectiveCanViewSalesTrend ? 'Today Sales' : 'My Shift Today'}: ${formatMoney(Number(analytics.todaySales || 0))} (${analytics.todayTxCount} receipts)`
        : `Today Sales: Hidden (${analytics.todayTxCount} receipts)`;
      const profitLine = canViewProfit && canExportSales
        ? `\nToday Net Profit: ${formatMoney(Number(analytics.todayNetProfit || 0))}`
        : '';
      const periodLine = canExportSales
        ? `\n${trendWindowDays}-Day Total Sales: ${formatMoney(Number(analytics.periodTotalSales || 0))}`
        : '';
      const expensesLine = canExportSales || canViewProfit
        ? `\nToday Expenses: ${formatMoney(Number(analytics.todayExpensesTotal || 0))}`
        : '';
      const text = `*Daily Overview (${analytics.formattedDate})*\n${salesSummary}${profitLine}${expensesLine}${periodLine}`;
      await triggerNativeOrWhatsAppShare({
        title: `Daily Overview - ${analytics.formattedDate}`,
        text,
      });
    });

  return (
    <section
      aria-label="Daily Overview"
      className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4"
    >
      {syncError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-[11px] text-amber-200"
        >
          <span className="min-w-0 flex-1 break-words">
            <strong className="font-bold text-amber-300">Cloud sync issue:</strong>{' '}
            {syncError} — totals below may be incomplete until synced.
          </span>
          {onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="shrink-0 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
            >
              Retry Sync
            </button>
          )}
        </div>
      )}
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
            <Activity className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              Daily Overview
            </h2>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-3 h-3 text-slate-500" />
              <span>{analytics.formattedDate}</span>
              <span className="text-slate-600">•</span>
              <span>{analytics.todayTxCount} receipts today</span>
            </p>
          </div>
        </div>

        {/* Trend Window Switcher + Header Download Trigger */}
        <div className="flex items-center gap-2">
          {effectiveCanViewSalesTrend && (
            <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-[11px] font-semibold">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setTrendWindowDays(days)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    trendWindowDays === days
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>
          )}
          {canExportReports && (
            <HeaderDownloadButton
              onClick={() => setIsDownloadModalOpen(true)}
              isBusy={isExportBusy}
            />
          )}
        </div>
      </div>

      {/* 3 Metric Cards with Recharts Daily Trend Sparklines */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* 1. Day's Total Sales */}
        <button
          type="button"
          onClick={() => onDrillToReport?.('sale_report', 'today')}
          className="bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer group"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {effectiveCanViewSalesTrend ? 'Total Sales (Today)' : 'My Shift Sales (Today)'}
              </p>
              <p className={`text-lg sm:text-xl font-extrabold tabular-nums mt-0.5 ${canViewTotalSales ? 'text-white' : 'text-slate-400'}`}>
                {canViewTotalSales ? formatMoney(analytics.todaySales) : 'Hidden'}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400">
                <DollarSign className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400 group-hover:text-sky-300">
                <span>View</span>
                <ChevronRight className="w-3 h-3" />
              </span>
            </div>
          </div>

          <div className="h-14 w-full min-w-0">
            {canViewTotalSales && effectiveCanViewSalesTrend ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  key={`sales-mini-${chartResetKey}`}
                  data={analytics.dailyTrendData}
                  margin={{ top: 4, right: 2, left: 2, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="daily-overview-sales-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="dateLabel" hide />
                  <YAxis hide domain={[0, 'auto']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.5rem',
                      fontSize: '11px',
                      color: '#f8fafc',
                      padding: '6px 8px',
                    }}
                    labelStyle={{ color: '#94a3b8', fontWeight: 600 }}
                    formatter={(value: any) => [
                      formatMoney(Number(value || 0)),
                      'Daily Sales',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    fill="url(#daily-overview-sales-grad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-400 px-2 text-center">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  {effectiveCanViewSalesTrend
                    ? 'Sales totals restricted'
                    : `${analytics.todayTxCount} receipt(s) • Own shift today`}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 pr-10 md:pr-0 border-t border-slate-800/80 w-full">
            <span>{analytics.todayUnitsSold} units sold</span>
            {effectiveCanViewSalesTrend && analytics.salesDeltaPct !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-semibold tabular-nums whitespace-nowrap ${
                  analytics.salesDeltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {analytics.salesDeltaPct >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {Math.abs(analytics.salesDeltaPct).toFixed(1)}% vs yest.
              </span>
            ) : effectiveCanViewSalesTrend ? (
              <span className="text-slate-500 whitespace-nowrap">{trendWindowDays}-day sparkline</span>
            ) : (
              <span className="text-sky-400 font-semibold whitespace-nowrap">{analytics.todayTxCount} receipts today</span>
            )}
          </div>
        </button>

        {/* 2. Day's Net Profit (Gated behind Store Owner PIN for non-privileged roles) */}
        {canViewProfit ? (
          <button
            type="button"
            onClick={() => onDrillToReport?.('profit_loss', 'today', 'netprofit')}
            className="bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer group"
          >
            <div className="flex items-start justify-between gap-2 w-full">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Net Profit (Today)
                </p>
                <p
                  className={`text-lg sm:text-xl font-extrabold tabular-nums mt-0.5 ${
                    profitIsNegative ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {profitIsNegative ? '-' : ''}{formatMoney(Math.abs(Math.round(analytics.todayNetProfit)))}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <div
                  className={`p-2 rounded-lg border ${
                    profitIsNegative
                      ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                      : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                </div>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 group-hover:text-emerald-300">
                  <span>View</span>
                  <ChevronRight className="w-3 h-3" />
                </span>
              </div>
            </div>

            <div className="h-14 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  key={`profit-mini-${chartResetKey}`}
                  data={analytics.dailyTrendData}
                  margin={{ top: 4, right: 2, left: 2, bottom: 2 }}
                >
                  <defs>
                    <linearGradient id="daily-overview-profit-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={profitIsNegative ? '#fb7185' : '#34d399'}
                        stopOpacity={0.45}
                      />
                      <stop
                        offset="95%"
                        stopColor={profitIsNegative ? '#fb7185' : '#34d399'}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="dateLabel" hide />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.5rem',
                      fontSize: '11px',
                      color: '#f8fafc',
                      padding: '6px 8px',
                    }}
                    labelStyle={{ color: '#94a3b8', fontWeight: 600 }}
                    formatter={(value: any) => [
                      formatMoney(Number(value || 0)),
                      'Daily Net Profit',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    stroke={profitIsNegative ? '#fb7185' : '#34d399'}
                    strokeWidth={2}
                    fill="url(#daily-overview-profit-grad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 pr-12 md:pr-0 border-t border-slate-800/80 w-full">
              <span>After COGS, exp &amp; 1.5% TOT</span>
              <span
                className={`font-semibold tabular-nums whitespace-nowrap ${
                  profitIsNegative ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {analytics.netMarginPct.toFixed(1)}% margin
              </span>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRequestOwnerUnlock?.()}
            className="bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer group"
          >
            <div className="flex items-start justify-between gap-2 w-full">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Net Profit (Today)
                </p>
                <p className="text-base sm:text-lg font-extrabold text-amber-300 mt-1 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Owner PIN Locked</span>
                </p>
              </div>
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
                <Lock className="w-4 h-4" />
              </div>
            </div>

            <div className="h-14 w-full rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-center justify-center text-[11px] text-slate-400 px-3 text-center">
              Tap to unlock profit &amp; margin analytics with Store Owner PIN
            </div>

            <div className="flex items-center justify-between text-[11px] text-amber-400 font-semibold pt-1 border-t border-slate-800/80">
              <span>Restricted to Store Owner</span>
              <span className="inline-flex items-center gap-0.5">
                <span>Unlock</span>
                <ChevronRight className="w-3 h-3" />
              </span>
            </div>
          </button>
        )}

        {/* 3. Inventory Turnover Rate */}
        <button
          type="button"
          onClick={() => onNavigateToInventory?.('all')}
          className="bg-slate-950/80 hover:bg-slate-900 border border-slate-800 hover:border-violet-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer group"
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Inventory Turnover Rate
              </p>
              <p className="text-lg sm:text-xl font-extrabold text-violet-300 tabular-nums mt-0.5">
                {analytics.turnoverRate.toFixed(2)}x
                <span className="text-xs font-semibold text-slate-400 ml-1.5">
                  ({analytics.turnoverPct.toFixed(1)}%)
                </span>
              </p>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="p-2 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-400">
                <RefreshCw className="w-4 h-4" />
              </div>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-violet-400 group-hover:text-violet-300">
                <span>View</span>
                <ChevronRight className="w-3 h-3" />
              </span>
            </div>
          </div>

          <div className="h-14 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                key={`turnover-mini-${chartResetKey}`}
                data={analytics.dailyTrendData}
                margin={{ top: 4, right: 2, left: 2, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="daily-overview-turnover-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#a78bfa" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="dateLabel" hide />
                <YAxis hide domain={[0, 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '11px',
                    color: '#f8fafc',
                    padding: '6px 8px',
                  }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 600 }}
                  formatter={(value: any) => [
                    `${Number(value || 0).toFixed(3)}x`,
                    'Daily Turnover Rate',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="turnoverRate"
                  stroke="#a78bfa"
                  strokeWidth={2}
                  fill="url(#daily-overview-turnover-grad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 pr-12 md:pr-0 border-t border-slate-800/80 w-full">
            <span>{canViewProfit ? 'COGS / Stock Cost Value' : 'Units Sold / Stock On Hand'}</span>
            <span className="font-semibold text-slate-300 tabular-nums whitespace-nowrap">
              {analytics.todayUnitsSold} / {analytics.totalStockUnits} units
            </span>
          </div>
        </button>
      </div>

      {/* Clickable Current Cash Balance / Cash In-Hand Card (Gated behind Owner PIN / Bank & Till permission) */}
      {effectiveCanViewCashBalance ? (
        <button
          type="button"
          onClick={() => onOpenCashInHand?.()}
          className="w-full bg-slate-950/80 hover:bg-slate-900 border border-emerald-500/30 hover:border-emerald-400/60 rounded-xl px-4 py-3 pr-14 sm:pr-4 flex items-center justify-between gap-3 text-left transition active:scale-[0.99] cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
                Cash In-Hand • Current Cash Balance
              </p>
              <p className="text-base sm:text-lg font-extrabold text-white font-mono tabular-nums">
                {analytics.currentCashBalance < 0 ? '-' : ''}
                {formatMoney(Math.abs(analytics.currentCashBalance), { showDecimals: true })}
              </p>
              {analytics.currentCashBalance < 0 && analytics.totalCashInflows === 0 && (
                <p className="text-[10px] text-amber-300 mt-0.5">
                  Historical cash inflows missing — run Menu → Repair / Full Resync (Once).
                </p>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 group-hover:text-emerald-300 shrink-0 whitespace-nowrap">
            <span>View &amp; Transfer</span>
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onRequestOwnerUnlock?.()}
          className="w-full bg-slate-950/80 hover:bg-slate-900 border border-amber-500/30 hover:border-amber-400/60 rounded-xl px-4 py-3 pr-14 sm:pr-4 flex items-center justify-between gap-3 text-left transition active:scale-[0.99] cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">
                Cash In-Hand • Account Balance
              </p>
              <p className="text-sm sm:text-base font-extrabold text-amber-200">
                Owner PIN Locked
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 group-hover:text-amber-300 shrink-0 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" />
            <span>Unlock</span>
          </span>
        </button>
      )}

      {/* Clickable Stock Health Alerts (Low Stock & Out of Stock -> ITEMS pre-filtered) */}
      {(analytics.lowStockCount > 0 || analytics.outOfStockCount > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateToInventory?.('low_stock')}
            className="bg-slate-950/80 hover:bg-slate-900 border border-amber-500/30 hover:border-amber-400/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition active:scale-[0.99] cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-amber-300 uppercase tracking-wider">Low Stock Alert</p>
                <p className="text-sm font-extrabold text-white tabular-nums">{analytics.lowStockCount} items running low</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-400 shrink-0">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToInventory?.('out_of_stock')}
            className="bg-slate-950/80 hover:bg-slate-900 border border-rose-500/30 hover:border-rose-400/60 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition active:scale-[0.99] cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-400 shrink-0">
                <PackageX className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-rose-300 uppercase tracking-wider">Out of Stock</p>
                <p className="text-sm font-extrabold text-white tabular-nums">{analytics.outOfStockCount} items at zero stock</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-rose-400 shrink-0">
              <span>View</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Dedicated Daily Sales Trend Sparkline Chart (Gated behind Owner PIN / broader report permissions) */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <span>Daily Sales Trend ({trendWindowDays}-Day Sparkline)</span>
              {!effectiveCanViewSalesTrend && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 px-1.5 py-0.5 rounded">
                  <Lock className="w-2.5 h-2.5" />
                  Owner PIN
                </span>
              )}
            </p>
            <p className="text-[11px] text-slate-400">
              {canViewTotalSales && effectiveCanViewSalesTrend ? (
                <>
                  Avg: <span className="text-slate-200 font-semibold tabular-nums">{formatMoney(Math.round(analytics.periodAvgDailySales))}/day</span>
                  {analytics.peakDay && analytics.peakDay.sales > 0 && (
                    <>
                      <span className="text-slate-600 mx-1.5">•</span>
                      Peak: <span className="text-sky-300 font-semibold tabular-nums">{analytics.peakDay.dateLabel} ({formatMoney(analytics.peakDay.sales)})</span>
                    </>
                  )}
                </>
              ) : (
                <span>Historical 7D/14D/30D sales trends require Store Owner PIN or broader report access</span>
              )}
            </p>
          </div>
          {canViewTotalSales && effectiveCanViewSalesTrend ? (
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {trendWindowDays}D Total: <span className="text-white">{formatMoney(analytics.periodTotalSales)}</span>
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-amber-300 inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Locked
            </span>
          )}
        </div>

        <div className="h-24 w-full min-w-0">
          {canViewTotalSales && effectiveCanViewSalesTrend ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                key={`sales-main-${chartResetKey}`}
                data={analytics.dailyTrendData}
                margin={{ top: 6, right: 6, left: 6, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="daily-sales-trend-main-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis hide domain={[0, 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '11px',
                    color: '#f8fafc',
                    padding: '6px 10px',
                  }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 600, marginBottom: '2px' }}
                  formatter={(value: any) => [
                    formatMoney(Number(value || 0)),
                    'Daily Sales',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#38bdf8"
                  strokeWidth={2.25}
                  fill="url(#daily-sales-trend-main-grad)"
                  dot={{ r: 2, fill: '#38bdf8', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#38bdf8', stroke: '#0f172a', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <button
              type="button"
              onClick={() => onRequestOwnerUnlock?.()}
              className="w-full h-full rounded-lg bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/40 flex flex-col sm:flex-row items-center justify-center gap-2 text-xs font-semibold text-amber-300 transition cursor-pointer px-4"
            >
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Unlock 7D / 14D / 30D Sales Trend with Store Owner PIN</span>
            </button>
          )}
        </div>
      </div>

      {canExportReports && (
        <DownloadAsModal
          isOpen={isDownloadModalOpen}
          onClose={() => setIsDownloadModalOpen(false)}
          subtitle={`Daily Overview • ${trendWindowDays}D Trend`}
          activeAction={exportAction}
          isBusy={isExportBusy}
          onExportExcel={handleExportOverviewCsv}
          onExportPdf={handleExportOverviewPdf}
          onShare={handleShareOverview}
        />
      )}
    </section>
  );
};
