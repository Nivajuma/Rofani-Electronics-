import { Product, Transaction } from '../types';
import { getTransactionLocalDateKey } from './dateHelpers';

export type AiQuickActionId =
  | 'open_todays_sales'
  | 'open_sales_history'
  | 'open_pos'
  | 'open_inventory'
  | 'open_restock'
  | 'open_cloud_sync'
  | 'open_settings'
  | 'open_cash_in_hand'
  | 'open_contacts';

export interface AiQuickAction {
  id: AiQuickActionId;
  label: string;
  primary?: boolean;
}

export interface LocalQuickHelpContext {
  storeName: string;
  workerRole: string;
  lowStockCount: number;
  totalProductsCount: number;
  totalSalesToday: number;
  pendingSyncCount?: number;
  products?: Product[];
  transactions?: Transaction[];
  formatMoney: (amount: number) => string;
}

export interface LocalQuickHelpResult {
  matchedTopic: string;
  reply: string;
  actions: AiQuickAction[];
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeTodayStats(transactions: Transaction[] = [], fallbackTotalToday: number) {
  const todayKey = getTodayDateKey();
  const todayTxs = transactions.filter((tx) => getTransactionLocalDateKey(tx) === todayKey);
  const count = todayTxs.length;
  const computedTotal = todayTxs.reduce((sum, tx) => sum + (Number(tx.grandTotal) || 0), 0);
  const totalSales = count > 0 ? computedTotal : fallbackTotalToday;

  let cashTotal = 0;
  let mpesaTotal = 0;
  let creditTotal = 0;
  todayTxs.forEach((tx) => {
    const mode = String(tx.paymentMethod || '').toLowerCase();
    const paid = Number(tx.amountPaid ?? tx.grandTotal ?? 0);
    const due = Number(tx.balanceDue || 0);
    if (due > 0) creditTotal += due;
    if (mode.includes('mpesa') || mode.includes('m-pesa') || mode.includes('till') || mode.includes('paybill')) {
      mpesaTotal += paid;
    } else if (mode.includes('cash')) {
      cashTotal += paid;
    }
  });

  const latest = todayTxs[0];
  return { count, totalSales, cashTotal, mpesaTotal, creditTotal, latest };
}

function computeStockStats(products: Product[] = [], fallbackLowStock: number, fallbackTotal: number) {
  const totalCount = products.length > 0 ? products.length : fallbackTotal;
  const outOfStock = products.filter((p) => Number(p.stockQuantity || 0) <= 0);
  const lowItems = products.filter((p) => {
    const qty = Number(p.stockQuantity || 0);
    const min = Number(p.minStockAlert ?? 5);
    return qty > 0 && qty <= min;
  });
  const preview = [...outOfStock, ...lowItems]
    .slice(0, 5)
    .map((p) => `${p.name} (${Math.max(0, Number(p.stockQuantity || 0))} ${p.unit || 'pcs'})`)
    .join(', ');

  return {
    totalCount,
    lowCount: products.length > 0 ? outOfStock.length + lowItems.length : fallbackLowStock,
    outCount: outOfStock.length,
    preview,
  };
}

/**
 * Matches common POS worker & cashier how-to questions locally in 0ms
 * so slow or 0.00 B/s mobile connections never block essential workflows.
 */
export function matchLocalQuickHelp(
  rawQuery: string,
  ctx: LocalQuickHelpContext,
  options?: { isFallbackOnNetworkError?: boolean }
): LocalQuickHelpResult | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  const normalized = q.replace(/['’]/g, '').replace(/\s+/g, ' ');
  const isOwnerOrAdmin = /\b(owner|admin)\b/i.test(ctx.workerRole || '');

  // 1. Receipt / Reprint / Print / Share Receipt
  if (
    /\b(reprint|receipt|receipts|invoice|print bill|whatsapp receipt|duplicate receipt)\b/.test(normalized)
  ) {
    if (!isOwnerOrAdmin) {
      return {
        matchedTopic: 'receipt',
        reply: [
          '### Printing or Sharing a Checkout Receipt',
          '1. For a sale you just completed, tap **Print Receipt**, **Download PDF**, or **Share on WhatsApp** directly on the Checkout Success screen.',
          '2. Historical sales reports and past transaction reprinting require **Owner / Admin** access.',
        ].join('\n'),
        actions: [{ id: 'open_pos', label: 'Open POS', primary: true }],
      };
    }
    return {
      matchedTopic: 'receipt',
      reply: [
        '### How to View, Reprint, or Share a Receipt',
        '1. Tap **Open Sales History** below (or go to **Reports → All Transactions / Sale Report**).',
        '2. Search by **Receipt Number**, **Customer Name**, or date to locate the sale.',
        '3. Tap the sale row to open its details, then choose **Print Receipt**, **Download PDF**, or **Share on WhatsApp**.',
        '4. For a brand-new checkout receipt, select **Print** or **Share** immediately on the Checkout Success screen.',
      ].join('\n'),
      actions: [
        { id: 'open_sales_history', label: 'Open Sales History', primary: true },
        { id: 'open_todays_sales', label: "Open Today's Sales" },
        { id: 'open_pos', label: 'Open POS' },
      ],
    };
  }

  // 2. Today's Sales / Daily Sales / Sales Summary
  if (
    /\b(today\s*sales?|todays\s*sales?|sales\s*today|daily\s*sales?|how\s*much.*sold\s*today|daily\s*profit|end\s*of\s*day)\b/.test(
      normalized
    )
  ) {
    if (!isOwnerOrAdmin) {
      return {
        matchedTopic: 'today_sales',
        reply: [
          '### Owner / Admin Access Required',
          '- Financial reports, daily sales totals, and profit analytics are restricted to **Store Owner / Admin** accounts.',
          '- You can continue processing sales, scanning items, and syncing offline sales from the **POS** screen.',
        ].join('\n'),
        actions: [{ id: 'open_pos', label: 'Open POS', primary: true }],
      };
    }
    const stats = computeTodayStats(ctx.transactions, ctx.totalSalesToday);
    const breakdownLine =
      stats.count > 0
        ? `- **Today's Live Total (${ctx.storeName}):** ${ctx.formatMoney(stats.totalSales)} across **${stats.count} receipt${stats.count === 1 ? '' : 's'}**` +
          (stats.cashTotal > 0 || stats.mpesaTotal > 0
            ? ` (Cash: ${ctx.formatMoney(stats.cashTotal)} · M-Pesa: ${ctx.formatMoney(stats.mpesaTotal)})`
            : '')
        : `- **Today's Sales:** ${ctx.formatMoney(stats.totalSales)}`;

    return {
      matchedTopic: 'today_sales',
      reply: [
        "### Checking Today's Sales & Totals",
        breakdownLine,
        '1. Tap **Open Today\'s Sales** below (or tap the **Today\'s Sales** summary card at the top of the POS screen).',
        '2. Filter or inspect individual receipts, payment modes, and worker names for today.',
        '3. To check physical drawer cash vs M-Pesa, tap **Open Cash In-Hand**.',
      ].join('\n'),
      actions: [
        { id: 'open_todays_sales', label: "Open Today's Sales", primary: true },
        { id: 'open_sales_history', label: 'Open Sales History' },
        { id: 'open_cash_in_hand', label: 'Open Cash In-Hand' },
      ],
    };
  }

  // 3. Sales Record / Sales History / Transactions
  if (
    /\b(sales\s*record|sales\s*records|sales\s*history|past\s*sales|all\s*transactions|day\s*book|sales\s*report|find\s*a\s*sale|check\s*sales)\b/.test(
      normalized
    ) ||
    (options?.isFallbackOnNetworkError && /\bsales?\b/.test(normalized))
  ) {
    if (!isOwnerOrAdmin) {
      return {
        matchedTopic: 'sales_record',
        reply: [
          '### Owner / Admin Access Required',
          '- Historical sales reports, analytics, and exported transaction logs are restricted to **Store Owner / Admin** accounts.',
          '- Completed POS sales on your device are safely queued and uploaded via **Sync Now**.',
        ].join('\n'),
        actions: [
          { id: 'open_pos', label: 'Open POS', primary: true },
          { id: 'open_cloud_sync', label: 'Open Cloud Sync' },
        ],
      };
    }
    const totalCount = ctx.transactions?.length ?? 0;
    return {
      matchedTopic: 'sales_record',
      reply: [
        '### Viewing Sales Records & History',
        totalCount > 0
          ? `- **Saved Locally & Synced:** ${totalCount} transaction record${totalCount === 1 ? '' : 's'} ready offline.`
          : '- All completed POS sales are saved locally first and synced to Cloud Firestore automatically.',
        '1. Tap **Open Sales History** below (or open **Reports → All Transactions**).',
        '2. Switch date presets (**Today**, **Yesterday**, **This Week**, **This Month**) or search by receipt number, item, customer, or worker.',
        '3. Tap any date or receipt row to drill down into itemized items and payment methods.',
      ].join('\n'),
      actions: [
        { id: 'open_sales_history', label: 'Open Sales History', primary: true },
        { id: 'open_todays_sales', label: "Open Today's Sales" },
      ],
    };
  }

  // 4. M-Pesa / Till / Paybill / STK Push / Mode of Payment
  if (
    /\b(mpesa|m-pesa|till|paybill|stk|stk\s*push|mode\s*of\s*payment|mobile\s*money|split\s*payment)\b/.test(
      normalized
    )
  ) {
    return {
      matchedTopic: 'mpesa',
      reply: [
        '### Processing M-Pesa Payments in Rofani POS',
        '1. Add items to the cart on the **POS** screen and tap **Complete Sale**.',
        '2. In the **Mode of Payment** dropdown, choose **M-Pesa** (or **Split Cash + M-Pesa** if the customer pays partially in cash).',
        '3. Enter the customer phone number for **STK Push** (if enabled) or record the M-Pesa confirmation code after checking the customer SMS/Till alert.',
        isOwnerOrAdmin
          ? '4. To update your shop **M-Pesa Till / Paybill Number**, go to **Store Settings → Business & Payment Info**.'
          : '4. Your shop **M-Pesa Till / Paybill** details are managed securely by the Store Owner in **Store Settings**.',
      ].join('\n'),
      actions: [
        { id: 'open_pos', label: 'Open POS Checkout', primary: true },
        ...(isOwnerOrAdmin
          ? [
              { id: 'open_sales_history' as const, label: 'Open Sales History' },
              { id: 'open_settings' as const, label: 'Open Store Settings' },
            ]
          : []),
      ],
    };
  }

  // 5. Sync / Offline / Queue / Cloud Sync / Sales Not Showing
  if (
    /\b(sync|syncing|offline|pending|queue|queued|upload|cloud|not\s*showing|owner\s*phone|internet|network|permission)\b/.test(
      normalized
    )
  ) {
    const pendingCount = ctx.pendingSyncCount ?? 0;
    return {
      matchedTopic: 'sync',
      reply: [
        '### Offline Mode & Cloud Sync Troubleshooting',
        pendingCount > 0
          ? `- **Pending Offline Queue:** ${pendingCount} record${pendingCount === 1 ? '' : 's'} waiting locally to upload — nothing is lost.`
          : '- **Pending Offline Queue:** 0 unsynced items detected on this device right now.',
        '1. Every sale recorded while offline or on `0.00 B/s` is safely saved on your phone first.',
        '2. When data returns, Rofani POS automatically authenticates your PIN session and uploads queued sales to the owner device.',
        '3. Tap **Open Cloud Sync** below and click **Sync / Retry Now** anytime to force an immediate upload and confirm connection.',
      ].join('\n'),
      actions: [
        { id: 'open_cloud_sync', label: 'Open Cloud Sync', primary: true },
        ...(isOwnerOrAdmin
          ? [{ id: 'open_todays_sales' as const, label: "Open Today's Sales" }]
          : [{ id: 'open_pos' as const, label: 'Open POS' }]),
      ],
    };
  }

  // 6. Stock / Inventory / Low Stock / Restock / Barcode / QR
  if (
    /\b(stock|inventory|low\s*stock|out\s*of\s*stock|restock|stock\s*in|barcode|qr|sku|add\s*item|add\s*product|product\s*photo)\b/.test(
      normalized
    )
  ) {
    const stockStats = computeStockStats(ctx.products, ctx.lowStockCount, ctx.totalProductsCount);
    return {
      matchedTopic: 'stock',
      reply: [
        '### Checking Stock, Barcodes & Restocking',
        `- **Catalog Summary:** ${stockStats.totalCount} total items · **${stockStats.lowCount} low/out of stock**` +
          (stockStats.outCount > 0 ? ` (${stockStats.outCount} at 0)` : '') +
          '.',
        ...(stockStats.preview ? [`- **Top Items Needing Attention:** ${stockStats.preview}`] : []),
        '1. Tap **Open Inventory** to view stock levels, edit item details, scan/print **QR & barcode labels**, or filter low-stock items.',
        '2. To receive new supplier deliveries with signature sign-off, tap **Open Stock-In / Purchases**.',
      ].join('\n'),
      actions: [
        { id: 'open_inventory', label: 'Open Inventory', primary: true },
        { id: 'open_restock', label: 'Open Stock-In' },
        { id: 'open_pos', label: 'Open POS' },
      ],
    };
  }

  // 7. Cash In-Hand / Drawer Balance / Bank Transfer
  if (/\b(cash\s*in\s*hand|cash\s*drawer|cashbook|bank\s*transfer|adjust\s*cash|vault)\b/.test(normalized)) {
    if (!isOwnerOrAdmin) {
      return {
        matchedTopic: 'cash_in_hand',
        reply: [
          '### Owner / Admin Access Required',
          '- **Cash In-Hand** balances, cashbooks, and vault/bank adjustments are restricted to **Store Owner / Admin** accounts.',
        ].join('\n'),
        actions: [{ id: 'open_pos', label: 'Open POS', primary: true }],
      };
    }
    return {
      matchedTopic: 'cash_in_hand',
      reply: [
        '### Cash In-Hand & Bank Transfers',
        '1. Tap **Open Cash In-Hand** below to see your live register cash balance calculated from cash sales minus cash expenses and deposits.',
        '2. Use **Bank Transfer** to record cash banked into your Bank or M-Pesa float account.',
        '3. Use **Adjust Cash** (owner PIN protected) for opening float or drawer reconciliations.',
      ].join('\n'),
      actions: [
        { id: 'open_cash_in_hand', label: 'Open Cash In-Hand', primary: true },
        { id: 'open_todays_sales', label: "Open Today's Sales" },
      ],
    };
  }

  // 8. Customer Credit / Debt / Partial Payment
  if (/\b(credit|debt|owe|partial\s*payment|balance\s*due|customer\s*balance|deposit)\b/.test(normalized)) {
    return {
      matchedTopic: 'credit',
      reply: [
        '### Recording Credit & Partial Customer Payments',
        '1. At checkout, select the **Customer** (never Walk-in for credit) and enter the partial amount paid — the remaining balance saves automatically to their profile.',
        '2. Tap **Open Customers & Credit** below to view all customers with balances due, record repayments, or apply advance deposits.',
      ].join('\n'),
      actions: [
        { id: 'open_contacts', label: 'Open Customers & Credit', primary: true },
        { id: 'open_pos', label: 'Open POS' },
      ],
    };
  }

  // Generic offline/timeout fallback when connection failed
  if (options?.isFallbackOnNetworkError) {
    return {
      matchedTopic: 'offline_general',
      reply: [
        '### Offline Quick Help Ready',
        isOwnerOrAdmin
          ? 'Your internet connection is currently too slow or offline to reach Gemini AI, but your POS works 100% offline. Use these instant shortcuts or ask about **today sales**, **sales record**, **receipt**, **mpesa**, **sync**, or **stock**:'
          : 'Your internet connection is currently too slow or offline to reach Gemini AI, but your POS works 100% offline. Use these instant shortcuts or ask about **mpesa**, **sync**, **stock**, or **credit**:',
      ].join('\n'),
      actions: isOwnerOrAdmin
        ? [
            { id: 'open_todays_sales', label: "Open Today's Sales", primary: true },
            { id: 'open_sales_history', label: 'Open Sales History' },
            { id: 'open_inventory', label: 'Open Inventory' },
            { id: 'open_cloud_sync', label: 'Open Cloud Sync' },
          ]
        : [
            { id: 'open_pos', label: 'Open POS', primary: true },
            { id: 'open_inventory', label: 'Open Inventory' },
            { id: 'open_cloud_sync', label: 'Open Cloud Sync' },
          ],
    };
  }

  return null;
}
