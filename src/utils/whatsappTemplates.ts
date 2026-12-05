import { getActiveStoreCurrency, formatMoney } from './currency';

export type WhatsAppTemplateId =
  | 'customer_receipt'
  | 'debt_reminder'
  | 'order_update'
  | 'daily_closing'
  | 'promo_offer';

export interface WhatsAppTemplateContext {
  storeName?: string;
  customerName?: string;
  receiptOrOrderNumber?: string;
  amount?: number;
  currency?: string;
  todaySalesTotal?: number;
  todayExpensesTotal?: number;
  todayTxCount?: number;
  itemName?: string;
  validUntil?: string;
  customNote?: string;
}

export interface WhatsAppTemplatePreset {
  id: WhatsAppTemplateId;
  title: string;
  badge: string;
  description: string;
  renderMessage: (ctx: WhatsAppTemplateContext) => string;
}

export const WHATSAPP_TEMPLATE_PRESETS: WhatsAppTemplatePreset[] = [
  {
    id: 'customer_receipt',
    title: 'Customer Sale Receipt',
    badge: 'POS Receipt',
    description: 'Send a clean digital receipt summary and thank-you note after checkout.',
    renderMessage: (ctx) => {
      const store = (ctx.storeName || 'Rofani POS').trim();
      const curr = ctx.currency || getActiveStoreCurrency();
      const amtStr = formatMoney(ctx.amount || 0, { currency: curr });
      const cust = ctx.customerName?.trim() || 'Valued Customer';
      const ref = ctx.receiptOrOrderNumber?.trim() || 'RCPT-001';
      return [
        `Hello *${cust}*, thank you for shopping at *${store}*!`,
        '',
        `*Digital Receipt Summary*`,
        `Receipt #: ${ref}`,
        `Amount Paid: *${amtStr}*`,
        ctx.itemName?.trim() ? `Items: ${ctx.itemName.trim()}` : '',
        ctx.customNote?.trim() ? `Note: ${ctx.customNote.trim()}` : '',
        '',
        `We appreciate your business. Reply anytime for inquiries or reorders!`,
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');
    },
  },
  {
    id: 'debt_reminder',
    title: 'Credit / Balance Reminder',
    badge: 'Receivables',
    description: 'Polite payment reminder for customers with pending credit balances.',
    renderMessage: (ctx) => {
      const store = (ctx.storeName || 'Rofani POS').trim();
      const curr = ctx.currency || getActiveStoreCurrency();
      const amtStr = formatMoney(ctx.amount || 0, { currency: curr });
      const cust = ctx.customerName?.trim() || 'Customer';
      return [
        `Hello *${cust}*, warm greetings from *${store}*.`,
        '',
        `This is a friendly reminder regarding your outstanding balance of *${amtStr}*.`,
        ctx.receiptOrOrderNumber?.trim() ? `Reference: ${ctx.receiptOrOrderNumber.trim()}` : '',
        ctx.customNote?.trim() ? `Payment Details: ${ctx.customNote.trim()}` : '',
        '',
        `Kindly let us know once settled so we can update your account statement. Thank you!`,
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');
    },
  },
  {
    id: 'order_update',
    title: 'Online Order Dispatch / Ready',
    badge: 'Orders',
    description: 'Notify an online store customer when their order is confirmed or ready for pickup/delivery.',
    renderMessage: (ctx) => {
      const store = (ctx.storeName || 'Rofani POS').trim();
      const curr = ctx.currency || getActiveStoreCurrency();
      const amtStr = formatMoney(ctx.amount || 0, { currency: curr });
      const cust = ctx.customerName?.trim() || 'Customer';
      const ord = ctx.receiptOrOrderNumber?.trim() || 'ORD-1001';
      return [
        `Hello *${cust}*!`,
        '',
        `Your order *${ord}* from *${store}* is ready / out for delivery.`,
        ctx.amount ? `Order Total: *${amtStr}*` : '',
        ctx.customNote?.trim() ? `Delivery Note: ${ctx.customNote.trim()}` : '',
        '',
        `Reply to this chat if you need directions or schedule adjustments.`,
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');
    },
  },
  {
    id: 'daily_closing',
    title: 'Daily Store Closing Summary',
    badge: 'Owner Report',
    description: 'Share today’s total sales, expenses, and net figure with partners or your archive.',
    renderMessage: (ctx) => {
      const store = (ctx.storeName || 'Rofani POS').trim();
      const curr = ctx.currency || getActiveStoreCurrency();
      const sales = ctx.todaySalesTotal || 0;
      const expenses = ctx.todayExpensesTotal || 0;
      const net = sales - expenses;
      const dateStr = new Date().toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      return [
        `*${store} — Daily Closing Summary (${dateStr})*`,
        '',
        `• Sales Revenue: *${formatMoney(sales, { currency: curr })}* (${ctx.todayTxCount || 0} receipts)`,
        `• Operating Expenses: *${formatMoney(expenses, { currency: curr })}*`,
        `• Net Operating Cash: *${formatMoney(net, { currency: curr })}*`,
        ctx.customNote?.trim() ? `Notes: ${ctx.customNote.trim()}` : '',
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');
    },
  },
  {
    id: 'promo_offer',
    title: 'Promo & New Stock Broadcast',
    badge: 'Marketing',
    description: 'Announce discounts, bundle offers, or fresh stock arrivals to regular customers.',
    renderMessage: (ctx) => {
      const store = (ctx.storeName || 'Rofani POS').trim();
      const curr = ctx.currency || getActiveStoreCurrency();
      const item = ctx.itemName?.trim() || 'Featured Store Items';
      const priceText = ctx.amount ? `*${formatMoney(ctx.amount, { currency: curr })}*` : 'Special Store Price';
      return [
        `Hello${ctx.customerName?.trim() ? ` *${ctx.customerName.trim()}*` : ''}! Fresh deals from *${store}*`,
        '',
        `*Featured Offer:* ${item}`,
        `*Offer Price:* ${priceText}`,
        ctx.validUntil?.trim() ? `*Valid Until:* ${ctx.validUntil.trim()}` : '',
        ctx.customNote?.trim() ? `${ctx.customNote.trim()}` : '',
        '',
        `Reply here or visit *${store}* today to reserve yours while stocks last!`,
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');
    },
  },
];
