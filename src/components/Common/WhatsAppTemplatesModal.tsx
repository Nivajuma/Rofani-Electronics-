import React, { useState, useEffect, useMemo } from 'react';
import { MessageCircle, Copy, Check, X, Sparkles, Send } from 'lucide-react';
import { Transaction, Expense, Customer, Product } from '../../types';
import {
  WHATSAPP_TEMPLATE_PRESETS,
  WhatsAppTemplateId,
} from '../../utils/whatsappTemplates';
import { buildWhatsAppLink } from '../../utils/whatsappShare';
import { useCurrency } from '../../utils/currency';
import { getLocalDateString } from '../../utils/dateHelpers';

interface WhatsAppTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName?: string;
  transactions?: Transaction[];
  expenses?: Expense[];
  customers?: Customer[];
  products?: Product[];
  initialTemplateId?: WhatsAppTemplateId;
}

export const WhatsAppTemplatesModal: React.FC<WhatsAppTemplatesModalProps> = ({
  isOpen,
  onClose,
  storeName = 'Rofani POS',
  transactions = [],
  expenses = [],
  customers = [],
  products = [],
  initialTemplateId = 'customer_receipt',
}) => {
  const { currency } = useCurrency();
  const [selectedId, setSelectedId] = useState<WhatsAppTemplateId>(initialTemplateId);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [itemName, setItemName] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);

  const todayStats = useMemo(() => {
    const today = getLocalDateString(new Date());
    const todaySales = transactions.filter((tx) => String(tx.date || '').slice(0, 10) === today);
    const todayExp = expenses.filter((ex) => String(ex.date || '').slice(0, 10) === today);
    return {
      salesTotal: todaySales.reduce((s, t) => s + Number(t.grandTotal || 0), 0),
      expensesTotal: todayExp.reduce((s, e) => s + Number(e.amount || 0), 0),
      txCount: todaySales.length,
    };
  }, [transactions, expenses]);

  const activePreset = useMemo(
    () =>
      WHATSAPP_TEMPLATE_PRESETS.find((p) => p.id === selectedId) ||
      WHATSAPP_TEMPLATE_PRESETS[0],
    [selectedId]
  );

  // Pre-seed context values when preset or modal opens
  useEffect(() => {
    if (!isOpen) return;
    if (selectedId === 'customer_receipt' && transactions.length > 0) {
      const latestTx = transactions[0];
      setCustomerName((prev) => prev || latestTx.customerName || '');
      setReferenceCode(latestTx.receiptNumber || '');
      setAmountInput(String(latestTx.grandTotal || ''));
    } else if (selectedId === 'debt_reminder') {
      const debtor = customers.find((c) => Number(c.currentBalanceDue || 0) > 0);
      if (debtor) {
        setCustomerName(debtor.name);
        setRecipientPhone(debtor.phone || '');
        setAmountInput(String(debtor.currentBalanceDue || ''));
      }
    } else if (selectedId === 'promo_offer' && products.length > 0 && !itemName) {
      setItemName(products[0].name);
      setAmountInput(String(products[0].sellingPrice || ''));
    }
  }, [isOpen, selectedId]);

  const regenerateMessage = (presetId: WhatsAppTemplateId = selectedId) => {
    const preset =
      WHATSAPP_TEMPLATE_PRESETS.find((p) => p.id === presetId) ||
      WHATSAPP_TEMPLATE_PRESETS[0];
    const parsedAmt = parseFloat(amountInput);
    const rendered = preset.renderMessage({
      storeName,
      customerName,
      receiptOrOrderNumber: referenceCode,
      amount: !isNaN(parsedAmt) ? parsedAmt : undefined,
      currency,
      todaySalesTotal: todayStats.salesTotal,
      todayExpensesTotal: todayStats.expensesTotal,
      todayTxCount: todayStats.txCount,
      itemName,
      customNote,
    });
    setMessageText(rendered);
  };

  useEffect(() => {
    if (!isOpen) return;
    regenerateMessage(selectedId);
  }, [
    isOpen,
    selectedId,
    storeName,
    customerName,
    referenceCode,
    amountInput,
    itemName,
    customNote,
    currency,
    todayStats.salesTotal,
    todayStats.expensesTotal,
    todayStats.txCount,
  ]);

  if (!isOpen) return null;

  const whatsappHref = buildWhatsAppLink({
    phone: recipientPhone,
    message: messageText || ' ',
  });

  const handleCopyMessage = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(messageText).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-slate-100 my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base text-white truncate">
                WhatsApp Share Templates
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Ready-to-send receipts, credit reminders, order updates &amp; closing summaries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
            aria-label="Close WhatsApp Templates"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {/* Template Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {WHATSAPP_TEMPLATE_PRESETS.map((preset) => {
              const active = preset.id === selectedId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-emerald-950/60 border-emerald-500 text-white shadow-md'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-xs truncate">{preset.title}</span>
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 shrink-0">
                      {preset.badge}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Template Parameters */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Customize {activePreset.title}</span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Recipient WhatsApp Phone (Optional)
                </label>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="e.g. 0712 345 678"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Customer / Recipient Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Jane Muthoni"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
              {selectedId !== 'daily_closing' && (
                <>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Amount ({currency})
                    </label>
                    <input
                      type="number"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      {selectedId === 'promo_offer' ? 'Featured Item / Offer' : 'Receipt / Order Reference'}
                    </label>
                    <input
                      type="text"
                      value={selectedId === 'promo_offer' ? itemName : referenceCode}
                      onChange={(e) =>
                        selectedId === 'promo_offer'
                          ? setItemName(e.target.value)
                          : setReferenceCode(e.target.value)
                      }
                      placeholder={selectedId === 'promo_offer' ? 'e.g. Cooking Oil 5L' : 'e.g. RCP-1042'}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">
                  Extra Note / Payment Instructions
                </label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="e.g. Pay via Till 1833804"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Editable Preview Message */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Editable Message Preview</span>
              <span className="font-mono">{messageText.length} chars</span>
            </div>
            <textarea
              rows={7}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-emerald-500 font-sans"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyMessage}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied!' : 'Copy Text'}</span>
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-lg transition"
          >
            <Send className="w-4 h-4" />
            <span>Send on WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
};
