import React, { useState, useEffect } from 'react';
import { X, ArrowLeft, DollarSign, CheckCircle2, Building2, Phone, CreditCard } from 'lucide-react';
import { Supplier, PaymentMethod, User } from '../../types';
import { useCurrency } from '../../utils/currency';

interface SupplierPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  supplier: Supplier | null;
  currentUser: User;
  onRecordPayment: (
    supplierId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    reference?: string,
    notes?: string
  ) => void;
}

export const SupplierPaymentModal: React.FC<SupplierPaymentModalProps> = ({
  isOpen,
  onClose,
  supplier,
  currentUser,
  onRecordPayment,
}) => {
  const { formatMoney, symbol } = useCurrency();
  const currentDebt = supplier?.currentBalanceDue || 0;
  const [amount, setAmount] = useState(currentDebt > 0 ? currentDebt.toString() : '0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && supplier) {
      const debt = supplier.currentBalanceDue || 0;
      setAmount(debt > 0 ? debt.toString() : '0');
      setPaymentMethod('mpesa');
      setReference('');
      setNotes('');
      setError('');
    }
  }, [isOpen, supplier?.id, supplier?.currentBalanceDue]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !supplier) return null;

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

    onRecordPayment(
      supplier.id,
      parsedAmount,
      paymentMethod,
      reference.trim() || undefined,
      notes.trim() || undefined
    );

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pay Supplier or Vendor"
        className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-lg w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Dark Header */}
        <div className="sticky top-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden xs:inline">Back</span>
            </button>
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base sm:text-lg text-slate-100 truncate">Pay Supplier / Vendor</h3>
              <p className="text-xs text-slate-400 truncate">
                Supplier: <span className="text-slate-200 font-semibold">{supplier.name}</span>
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

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-32 sm:pb-6 space-y-4">
          {/* Balance Status Banner */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Outstanding Accounts Payable
              </span>
              <div className="text-2xl font-black text-rose-400 font-mono">
                {formatMoney(currentDebt, { showDecimals: true })}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Total Lifetime Restock
              </span>
              <div className="text-sm font-bold text-slate-200 font-mono">
                {formatMoney(supplier.totalSuppliedValue || 0)}
              </div>
            </div>
          </div>

          {supplier.bankDetails && (
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-[11px] text-slate-300">
              <span className="text-slate-500 font-semibold block text-[10px] uppercase">Payment Destination</span>
              <span className="font-mono text-sky-400">{supplier.bankDetails}</span>
            </div>
          )}

          <form id="supplier-payment-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
            {/* Quick Pay Buttons */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Quick Payment Fill</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickAmount(currentDebt)}
                  className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-indigo-400 border border-slate-700 rounded-xl font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Full Pay</span>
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
                  onClick={() => handleQuickAmount(10000)}
                  className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl font-semibold transition cursor-pointer truncate"
                >
                  {formatMoney(10000)}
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
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-lg font-bold text-indigo-400 font-mono outline-none transition"
                />
              </div>
              {error && <p className="text-rose-400 text-[10px] mt-1">{error}</p>}
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Payment Method / Source</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'mpesa'
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">M-Pesa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'bank_transfer'
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Bank EFT</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'cash'
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Cash</span>
                </button>
              </div>
            </div>

            {/* Reference Number */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Bank Ref / M-Pesa Transaction ID / Cheque #
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. QLK9028KLM or EFT-2026-90"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none uppercase font-mono transition"
              />
            </div>

            {/* Notes / Invoice Ref */}
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Invoice Reference / Description</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Payment for Batch INV-2026-919 headphones restock..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
              />
            </div>

            <div className="pt-2 text-[10px] text-slate-500">
              Recorded by: <span className="text-slate-400 font-semibold">{currentUser.name}</span>. This will debit the cash ledger under 'Supplier Cash Payment'.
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
            form="supplier-payment-form"
            className="flex-1 sm:flex-none px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirm Supplier Payout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
