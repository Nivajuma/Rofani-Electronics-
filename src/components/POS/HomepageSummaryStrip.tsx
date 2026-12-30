import React, { useMemo, useState } from 'react';
import {
  Wallet,
  CreditCard,
  TrendingUp,
  PackagePlus,
  DollarSign,
  Receipt,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ChevronRight,
} from 'lucide-react';
import {
  CashTransaction,
  Customer,
  Expense,
  OnlineOrder,
  PurchaseOrder,
  RestockRecord,
  Supplier,
  Transaction,
} from '../../types';
import { HomepageSummaryCardToggles } from '../../utils/shopProtectionSettings';
import { useCurrency } from '../../utils/currency';
import { getTransactionLocalDateKey } from '../../utils/dateHelpers';
import { computeCashInHandSummary } from '../../utils/cashInHand';

export type HomepageSummaryCardKey =
  | 'cashInHand'
  | 'toReceiveCredit'
  | 'toPay'
  | 'todaysSales'
  | 'todaysStockIn'
  | 'todaysProfit'
  | 'expenses'
  | 'orders';

interface HomepageSummaryStripProps {
  toggles: HomepageSummaryCardToggles;
  transactions: Transaction[];
  customers: Customer[];
  suppliers?: Supplier[];
  expenses?: Expense[];
  restockRecords?: RestockRecord[];
  onlineOrders?: OnlineOrder[];
  purchaseOrders?: PurchaseOrder[];
  cashTransactions?: CashTransaction[];
  canViewProfit: boolean;
  canViewTotalSales?: boolean;
  canViewCashInHand?: boolean;
  canViewToPay?: boolean;
  canViewToReceive?: boolean;
  canViewStockIn?: boolean;
  canViewExpenses?: boolean;
  canViewOrders?: boolean;
  isShopOwner?: boolean;
  onCardClick?: (cardKey: HomepageSummaryCardKey) => void;
}

const getTodayIsoPrefix = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const isToday = (val: string | number | undefined, todayKey: string): boolean => {
  if (!val) return false;
  const d = new Date(val);
  if (isNaN(d.getTime())) return false;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}` === todayKey;
};

export const HomepageSummaryStrip: React.FC<HomepageSummaryStripProps> = ({
  toggles,
  transactions,
  customers,
  suppliers = [],
  expenses = [],
  restockRecords = [],
  onlineOrders = [],
  purchaseOrders = [],
  cashTransactions = [],
  canViewProfit,
  canViewTotalSales = false,
  canViewCashInHand = false,
  canViewToPay = false,
  canViewToReceive = false,
  canViewStockIn = false,
  canViewExpenses = false,
  canViewOrders = false,
  isShopOwner = false,
  onCardClick,
}) => {
  const { formatMoney } = useCurrency();
  const [collapsed, setCollapsed] = useState(false);

  const metrics = useMemo(() => {
    const todayKey = getTodayIsoPrefix();
    const todayTx = transactions.filter((t) => getTransactionLocalDateKey(t) === todayKey);

    const todaysSales = todayTx.reduce((s, t) => s + (Number(t.grandTotal ?? t.total ?? 0) || 0), 0);
    const todaysSalesCount = todayTx.length;

    let todayCashCollected = 0;
    let todaysCogs = 0;
    todayTx.forEach((tx) => {
      if (tx.payments && tx.payments.length > 0) {
        tx.payments.forEach((p) => {
          if (p.method === 'cash') todayCashCollected += p.amount || 0;
        });
      } else {
        const pm = String((tx as any).paymentMethod || 'cash').toLowerCase();
        if (pm === 'cash' || pm === 'wallet') {
          todayCashCollected += tx.amountPaid || 0;
        }
      }
      (tx.items || []).forEach((it) => {
        const cost = Number(it.product?.costPrice ?? it.product?.buyingPrice ?? 0) || 0;
        const qty = (Number(it.quantity || 0)) + (Number(it.freeQuantity || 0));
        todaysCogs += cost * qty;
      });
    });

    const todayExp = expenses.filter((e) => isToday(e.date, todayKey));
    const todaysExpenses = todayExp.reduce((s, e) => s + (e.amount || 0), 0);

    const cashInHandSummary = computeCashInHandSummary({
      transactions,
      expenses,
      cashTransactions,
    });
    const cashInHand = cashInHandSummary.currentCashBalance;

    const toReceiveCredit = customers.reduce(
      (s, c) => s + Math.max(0, c.currentBalanceDue || 0),
      0
    );

    const toPaySuppliers = suppliers.reduce(
      (s, sup) => s + Math.max(0, sup.currentBalanceDue ?? sup.currentBalance ?? 0),
      0
    );

    const todayRestock = restockRecords.filter((r) => isToday(r.date, todayKey));
    const todaysStockInValue = todayRestock.reduce((s, r) => s + (r.totalCost || 0), 0);
    const todaysStockInUnits = todayRestock.reduce((s, r) => s + (r.quantityAdded || 0), 0);

    const todaysProfit = todaysSales - todaysCogs - todaysExpenses;

    const pendingOnline = onlineOrders.filter(
      (o) =>
        o.orderStatus === 'Pending' ||
        o.orderStatus === 'Confirmed' ||
        o.orderStatus === 'Preparing' ||
        o.orderStatus === 'Out for Delivery / Ready'
    ).length;
    const pendingPurchase = purchaseOrders.filter(
      (po) => po.status === 'Pending'
    ).length;
    const totalPendingOrders = pendingOnline + pendingPurchase;

    return {
      cashInHand,
      toReceiveCredit,
      toPaySuppliers,
      todaysSales,
      todaysSalesCount,
      todaysStockInValue,
      todaysStockInUnits,
      todaysProfit,
      todaysExpenses,
      todayExpCount: todayExp.length,
      totalPendingOrders,
      pendingOnline,
      pendingPurchase,
    };
  }, [transactions, customers, suppliers, expenses, restockRecords, onlineOrders, purchaseOrders, cashTransactions]);

  const visibleCards = [
    (isShopOwner || canViewCashInHand) && toggles.cashInHand && {
      key: 'cashInHand',
      label: 'Cash in Hand',
      value: formatMoney(metrics.cashInHand),
      sub: 'Live cash register',
      icon: Wallet,
      accent: 'text-emerald-400',
      border: 'border-emerald-500/25',
    },
    (isShopOwner || canViewToReceive) && toggles.toReceiveCredit && {
      key: 'toReceiveCredit',
      label: 'To Receive',
      value: formatMoney(metrics.toReceiveCredit),
      sub: 'Customer credit',
      icon: CreditCard,
      accent: 'text-amber-400',
      border: 'border-amber-500/25',
    },
    (isShopOwner || canViewToPay) && toggles.toPay && {
      key: 'toPay',
      label: 'To Pay',
      value: formatMoney(metrics.toPaySuppliers),
      sub: 'Supplier payables',
      icon: CreditCard,
      accent: 'text-rose-400',
      border: 'border-rose-500/25',
    },
    (isShopOwner || canViewTotalSales) && toggles.todaysSales && {
      key: 'todaysSales',
      label: "Today's Sales",
      value: formatMoney(metrics.todaysSales),
      sub: `${metrics.todaysSalesCount} ${metrics.todaysSalesCount === 1 ? 'receipt' : 'receipts'}`,
      icon: TrendingUp,
      accent: 'text-sky-400',
      border: 'border-sky-500/25',
    },
    (isShopOwner || canViewStockIn) && toggles.todaysStockIn && {
      key: 'todaysStockIn',
      label: "Today's Stock-In",
      value: formatMoney(metrics.todaysStockInValue),
      sub: `${metrics.todaysStockInUnits} units added`,
      icon: PackagePlus,
      accent: 'text-indigo-400',
      border: 'border-indigo-500/25',
    },
    (isShopOwner || canViewProfit) && toggles.todaysProfit && canViewProfit && {
      key: 'todaysProfit',
      label: "Today's Profit",
      value: formatMoney(metrics.todaysProfit),
      sub: 'Net est. today',
      icon: DollarSign,
      accent: metrics.todaysProfit >= 0 ? 'text-emerald-400' : 'text-rose-400',
      border: metrics.todaysProfit >= 0 ? 'border-emerald-500/25' : 'border-rose-500/25',
    },
    (isShopOwner || canViewExpenses) && toggles.expenses && {
      key: 'expenses',
      label: 'Expenses',
      value: formatMoney(metrics.todaysExpenses),
      sub: `${metrics.todayExpCount} today`,
      icon: Receipt,
      accent: 'text-rose-400',
      border: 'border-rose-500/25',
    },
    (isShopOwner || canViewOrders) && toggles.orders && {
      key: 'orders',
      label: 'Orders',
      value: `${metrics.totalPendingOrders}`,
      sub:
        metrics.pendingOnline > 0 || metrics.pendingPurchase > 0
          ? `${metrics.pendingOnline} online • ${metrics.pendingPurchase} stock`
          : 'No open orders',
      icon: ShoppingBag,
      accent: 'text-cyan-400',
      border: 'border-cyan-500/25',
    },
  ].filter(Boolean) as Array<{
    key: HomepageSummaryCardKey;
    label: string;
    value: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    border: string;
  }>;

  if (visibleCards.length === 0) return null;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-2.5 shadow-md">
      <div className="flex items-center justify-between px-1 pb-1.5">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          Live Shop Summary
        </span>
        <button
          type="button"
          onClick={() => setCollapsed((p) => !p)}
          className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
        >
          <span>{collapsed ? 'Show Cards' : 'Hide'}</span>
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div
          className={`grid gap-2 ${
            visibleCards.length <= 2
              ? 'grid-cols-2'
              : visibleCards.length <= 4
              ? 'grid-cols-2 sm:grid-cols-4'
              : visibleCards.length <= 7
              ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
              : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8'
          }`}
        >
          {visibleCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onCardClick?.(card.key)}
                className={`bg-slate-950/90 hover:bg-slate-900 border ${card.border} hover:border-slate-500/70 rounded-xl px-2.5 py-2 flex flex-col justify-between min-w-0 text-left transition active:scale-[0.98] cursor-pointer group`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span className="text-[10px] font-semibold text-slate-400 truncate">
                    {card.label}
                  </span>
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${card.accent}`} />
                </div>
                <div className={`text-xs sm:text-sm font-black tabular-nums truncate mt-0.5 ${card.accent}`}>
                  {card.value}
                </div>
                <div className="flex items-center justify-between gap-1 w-full mt-0.5">
                  <span className="text-[10px] text-slate-500 truncate">{card.sub}</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400 group-hover:text-sky-400 transition shrink-0">
                    <span>View</span>
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
