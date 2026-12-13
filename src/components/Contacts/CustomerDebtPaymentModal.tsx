import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowLeft, DollarSign, CheckCircle2, Phone, FileText, Smartphone } from 'lucide-react';
import { Customer, PaymentMethod, User } from '../../types';
import { MpesaPromptModal } from '../POS/MpesaPromptModal';
import { useCurrency } from '../../utils/currency';

interface CustomerDebtPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  currentUser: User;
  onRecordPayment: (
    customerId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string
  ) => void;
}

export const CustomerDebtPaymentModal: React.FC<CustomerDebtPaymentModalProps> = ({
  isOpen,
  onClose,
  customer,
  currentUser,
  onRecordPayment,
}) => {
  const { formatMoney, symbol } = useCurrency();
  const currentDebt = customer?.currentBalanceDue || 0;
  const [amount, setAmount] = useState(currentDebt > 0 ? currentDebt.toString() : '0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [showMpesaPromptModal, setShowMpesaPromptModal] = useState(false);

  useEffect(() => {
    if (isOpen && customer) {
      const debt = customer.currentBalanceDue || 0;
      setAmount(debt > 0 ? debt.toString() : '0');
      setPaymentMethod('mpesa');
      setReference('');
      setNotes('');
      setError('');
      setShowMpesaPromptModal(false);
    }
  }, [isOpen, customer?.id, customer?.currentBalanceDue]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showMpesaPromptModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showMpesaPromptModal, onClose]);

  if (!isOpen || !customer) return null;

  const handleQuickAmount = (val: number) => {
    setAmount(val.toString());
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid payment amount greater than 0');
      return;
    }

    if (parsedAmount > currentDebt && currentDebt > 0) {
      if (!window.confirm(`The amount (${formatMoney(parsedAmount)}) exceeds the balance due (${formatMoney(currentDebt)}). Do you wish to continue and record advance credit?`)) {
        return;
      }
    }

    onRecordPayment(
      customer.id,
      parsedAmount,
      paymentMethod,
      reference.trim() || undefined,
      notes.trim() || undefined
    );

    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-sm flex flex-col sm:items-center sm:justify-center p-0 sm:p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Payment-In / Debt Settlement"
        className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-lg w-full flex-1 sm:flex-initial h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Dark Header */}
        <div className="sticky top-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base text-slate-100 truncate">
                Payment-In / Debt Settlement
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Customer: <span className="text-slate-200 font-semibold">{customer.name}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-32 space-y-4">
          {/* Balance Status Banner */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Outstanding Debt Balance
              </span>
              <div className="text-2xl font-black text-rose-400 font-mono">
                {formatMoney(currentDebt, { showDecimals: true })}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Lifetime Purchases
              </span>
              <div className="text-sm font-bold text-slate-200 font-mono">
                {formatMoney(customer.totalPurchases)}
              </div>
            </div>
          </div>

          <form id="customer-debt-payment-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Quick Pay Buttons */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Quick Payment Fill</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickAmount(currentDebt)}
                  className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-xl font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Full (100%)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAmount(Math.round(currentDebt / 2))}
                  className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-sky-400 border border-slate-700 rounded-xl font-semibold transition cursor-pointer truncate"
                >
                  50% ({formatMoney(Math.round(currentDebt / 2))})
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickAmount(1000)}
                  className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl font-semibold transition cursor-pointer truncate"
                >
                  {formatMoney(1000)}
                </button>
              </div>
            </div>

            {/* Amount Input */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Payment Amount ({symbol}) <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="0"
                  value={amount === '0' || amount === '' ? '' : amount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError('');
                  }}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-lg font-bold text-emerald-400 font-mono outline-none transition"
                />
              </div>
              {error && <p className="text-rose-400 text-[10px] mt-1">{error}</p>}
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Payment Method</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'mpesa'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" /> M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" /> Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cheque')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'cheque'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Cheque / Bank
                </button>
              </div>
            </div>

            {/* M-PESA STK Push Quick Prompt Button */}
            {paymentMethod === 'mpesa' && (
              <div className="bg-emerald-950/40 border border-emerald-500/30 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-emerald-400 font-extrabold flex items-center gap-1.5 text-xs">
                    <Smartphone className="w-4 h-4 text-emerald-300" />
                    <span>Prompt Customer M-PESA Phone (STK Push)</span>
                  </span>
                  <span className="text-[10px] text-emerald-300/80 font-mono">
                    {customer.phone && customer.phone !== 'N/A' ? customer.phone : 'Enter phone in prompt'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Customer provides their Safaricom phone number and enters their PIN on their phone when the prompt appears.
                </p>
                <button
                  type="button"
                  id="btn-customer-debt-mpesa-prompt"
                  onClick={() => setShowMpesaPromptModal(true)}
                  className="w-full bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-extrabold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-emerald-100" />
                  <span>📱 Prompt Customer's Phone ({formatMoney(amount || 0, { showDecimals: true })})</span>
                </button>
              </div>
            )}

            {/* Reference / M-Pesa Code */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Transaction Ref / M-Pesa Code / Cheque #
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. QGH798KLM or Cheque #00492"
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none uppercase font-mono transition"
              />
            </div>

            {/* Notes */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Payment Memo / Receipt Note</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Part payment for suits invoice #RCP-2026-004..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
              />
            </div>

            <div className="pt-2 text-[10px] text-slate-500">
              Recorded by: <span className="text-slate-400 font-semibold">{currentUser.name}</span> ({currentUser.role}). This will automatically credit the cash ledger and deduct the debt.
            </div>
          </form>
        </div>

        {/* Sticky Action Footer */}
        <div className="sticky bottom-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-4 sm:px-6 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition font-semibold text-xs sm:text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="customer-debt-payment-form"
            className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition font-bold text-xs sm:text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Record Payment / Save</span>
          </button>
        </div>
      </div>

      {/* M-PESA STK Push Modal */}
      <MpesaPromptModal
        isOpen={showMpesaPromptModal}
        onClose={() => setShowMpesaPromptModal(false)}
        amount={parseFloat(amount) || currentDebt}
        initialPhone={customer.phone && customer.phone !== 'N/A' ? customer.phone : ''}
        customerName={customer.name}
        accountReference={`DEBT-${customer.name.slice(0, 6).toUpperCase()}`}
        onPaymentSuccess={(receiptCode, phone) => {
          setReference(receiptCode);
          setNotes(`Paid via Lipa Na M-PESA STK Push (${receiptCode}) from mobile ${phone}`);
        }}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
