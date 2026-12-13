import React, { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ArrowLeft,
  Wallet,
  DollarSign,
  CheckCircle2,
  Phone,
  Smartphone,
  Receipt,
  CreditCard,
} from 'lucide-react';
import { Customer, PaymentMethod, Transaction, User } from '../../types';
import { MpesaPromptModal } from '../POS/MpesaPromptModal';
import { useCurrency } from '../../utils/currency';
import { SearchableCustomerPickerModal } from '../Common/SearchableCustomerPickerModal';
import { getDueDateStatus } from '../../utils/creditDueDate';

interface CustomerDepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  customers?: Customer[];
  onSelectCustomer?: (customer: Customer) => void;
  onAddCustomer?: (customer: Customer) => void;
  transactions: Transaction[];
  currentUser: User;
  initialMode?: 'deposit' | 'partial_payment';
  initialTransactionId?: string;
  onRecordDepositOrPayment: (params: {
    customerId: string;
    mode: 'deposit' | 'partial_payment';
    amount: number;
    paymentMethod: PaymentMethod | 'store_credit';
    linkedTransactionId?: string;
    referenceNo?: string;
    notes?: string;
  }) => void;
}

export const CustomerDepositModal: React.FC<CustomerDepositModalProps> = ({
  isOpen,
  onClose,
  customer,
  customers,
  onSelectCustomer,
  onAddCustomer,
  transactions,
  currentUser,
  initialMode = 'deposit',
  initialTransactionId,
  onRecordDepositOrPayment,
}) => {
  const { formatMoney, symbol } = useCurrency();
  const [mode, setMode] = useState<'deposit' | 'partial_payment'>(initialMode);
  const [selectedTxId, setSelectedTxId] = useState<string>(initialTransactionId || '');
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | 'store_credit'>('mpesa');
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [showMpesaPrompt, setShowMpesaPrompt] = useState<boolean>(false);
  const [showCustomerPicker, setShowCustomerPicker] = useState<boolean>(false);

  const unpaidOrPartialInvoices = useMemo(() => {
    if (!customer) return [];
    return transactions.filter((t) => {
      const matchesCust =
        (t.customerId && t.customerId === customer.id) ||
        (t.customerName && t.customerName.toLowerCase() === customer.name.toLowerCase());
      return matchesCust && (t.balanceDue || 0) > 0;
    });
  }, [customer, transactions]);

  useEffect(() => {
    if (!isOpen || !customer) return;
    setMode(initialMode);
    setError('');
    setReferenceNo('');
    setNotes('');
    if (initialMode === 'partial_payment') {
      const targetTx =
        unpaidOrPartialInvoices.find((t) => t.id === initialTransactionId) ||
        unpaidOrPartialInvoices[0];
      setSelectedTxId(targetTx?.id || '');
      const suggested = targetTx?.balanceDue || customer.currentBalanceDue || 0;
      setAmount(suggested > 0 ? String(suggested) : '');
      setPaymentMethod('mpesa');
    } else {
      setSelectedTxId('');
      setAmount('');
      setPaymentMethod('mpesa');
    }
  }, [isOpen, customer, initialMode, initialTransactionId, unpaidOrPartialInvoices]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showMpesaPrompt && !showCustomerPicker) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showMpesaPrompt, showCustomerPicker, onClose]);

  if (!isOpen || !customer) return null;

  const depositBalance = customer.depositBalance || 0;
  const currentDebt = customer.currentBalanceDue || 0;
  const selectedInvoice = unpaidOrPartialInvoices.find((t) => t.id === selectedTxId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }

    if (mode === 'partial_payment' && paymentMethod === 'store_credit') {
      if (depositBalance <= 0) {
        setError('This customer has no available advance deposit balance.');
        return;
      }
      if (parsedAmount > depositBalance) {
        setError(`Amount exceeds available deposit balance (${formatMoney(depositBalance)}).`);
        return;
      }
    }

    onRecordDepositOrPayment({
      customerId: customer.id,
      mode,
      amount: parsedAmount,
      paymentMethod,
      linkedTransactionId: mode === 'partial_payment' && selectedTxId ? selectedTxId : undefined,
      referenceNo: referenceNo.trim() || undefined,
      notes: notes.trim() || undefined,
    });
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
        aria-label="Payment-In / Customer Deposit"
        className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-lg w-full flex-1 sm:flex-initial h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Dark Header */}
        <div className="sticky top-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base text-white truncate">
                Payment-In &amp; Customer Deposit
              </h3>
              <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                <span className="truncate">
                  Customer: <strong className="text-slate-200">{customer.name}</strong>
                </span>
                {customers && customers.length > 0 && onSelectCustomer && (
                  <button
                    type="button"
                    onClick={() => setShowCustomerPicker(true)}
                    className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-sky-300 cursor-pointer transition shrink-0"
                  >
                    Switch Customer
                  </button>
                )}
              </div>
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

        {/* Scrollable Form Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-32 space-y-4">
          {/* Account Balances Strip */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Advance Deposit Wallet
              </span>
              <span className="text-lg font-black font-mono text-emerald-400">
                {formatMoney(depositBalance, { showDecimals: true })}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Outstanding Credit Debt
              </span>
              <span className={`text-lg font-black font-mono ${currentDebt > 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {formatMoney(currentDebt, { showDecimals: true })}
              </span>
            </div>
          </div>

          {/* Mode Switch */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-2xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('deposit');
                if (paymentMethod === 'store_credit') setPaymentMethod('mpesa');
                setError('');
              }}
              className={`py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'deposit'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Advance Deposit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('partial_payment');
                setError('');
                if (unpaidOrPartialInvoices[0] && !selectedTxId) {
                  setSelectedTxId(unpaidOrPartialInvoices[0].id);
                  setAmount(String(unpaidOrPartialInvoices[0].balanceDue || ''));
                } else if (currentDebt > 0 && !amount) {
                  setAmount(String(currentDebt));
                }
              }}
              className={`py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'partial_payment'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Partial / Invoice Pay</span>
            </button>
          </div>

          <form id="customer-deposit-payment-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {mode === 'partial_payment' && unpaidOrPartialInvoices.length > 0 && (
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Apply Toward Specific Sale / Partial Invoice
                </label>
                <select
                  value={selectedTxId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedTxId(id);
                    const tx = unpaidOrPartialInvoices.find((item) => item.id === id);
                    if (tx) setAmount(String(tx.balanceDue || ''));
                  }}
                  className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2.5 text-slate-100 outline-none"
                >
                  <option value="">Auto-allocate across oldest open invoices (General Balance)</option>
                  {unpaidOrPartialInvoices.map((tx) => {
                    const txDue = getDueDateStatus(tx.dueDate, tx.dueTime, tx.balanceDue);
                    return (
                      <option key={tx.id} value={tx.id}>
                        {tx.receiptNumber} • {new Date(tx.date).toLocaleDateString()} • Due: {formatMoney(tx.balanceDue)} (Paid {formatMoney(tx.amountPaid)}/{formatMoney(tx.grandTotal)})
                        {txDue.hasDueDate ? ` • Deadline ${txDue.formattedDate}${txDue.isOverdue ? ' [OVERDUE]' : ''}` : ''}
                      </option>
                    );
                  })}
                </select>
                {selectedInvoice && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-amber-300">
                    <span>Selected balance: {formatMoney(selectedInvoice.balanceDue, { showDecimals: true })}</span>
                    {selectedInvoice.dueDate && (() => {
                      const selDue = getDueDateStatus(selectedInvoice.dueDate, selectedInvoice.dueTime, selectedInvoice.balanceDue);
                      return (
                        <span className={`font-semibold ${selDue.isOverdue ? 'text-rose-400' : 'text-sky-300'}`}>
                          (Due {selDue.formattedDate}{selDue.isOverdue ? ' • OVERDUE' : ''})
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => setAmount(String(Math.round(selectedInvoice.balanceDue / 2)))}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold cursor-pointer"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmount(String(selectedInvoice.balanceDue))}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold cursor-pointer"
                    >
                      Full (100%)
                    </button>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                {mode === 'deposit' ? `Advance Deposit Amount (${symbol}) *` : `Partial / Settlement Amount (${symbol}) *`}
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                placeholder="e.g. 2500"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError('');
                }}
                className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-base font-black font-mono text-emerald-400 outline-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {mode === 'partial_payment' && currentDebt > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAmount(String(selectedInvoice?.balanceDue || currentDebt));
                        setError('');
                      }}
                      className="px-2.5 py-1 bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-700/60 text-emerald-300 rounded-lg text-[11px] font-mono font-bold cursor-pointer"
                    >
                      100% ({formatMoney(selectedInvoice?.balanceDue || currentDebt)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAmount(String(Math.round((selectedInvoice?.balanceDue || currentDebt) / 2)));
                        setError('');
                      }}
                      className="px-2.5 py-1 bg-sky-950/70 hover:bg-sky-900/80 border border-sky-700/60 text-sky-300 rounded-lg text-[11px] font-mono font-bold cursor-pointer"
                    >
                      50% ({formatMoney(Math.round((selectedInvoice?.balanceDue || currentDebt) / 2))})
                    </button>
                  </>
                )}
                {[500, 1000, 2000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmount(String(preset));
                      setError('');
                    }}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-mono font-bold cursor-pointer"
                  >
                    +{formatMoney(preset)}
                  </button>
                ))}
              </div>
              {error && <p className="text-rose-400 text-[11px] mt-1 font-semibold">{error}</p>}
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Payment Channel</label>
              <div className={`grid ${mode === 'partial_payment' && depositBalance > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2`}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('mpesa')}
                  className={`py-2.5 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'mpesa'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" /> M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2.5 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" /> Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`py-2.5 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    paymentMethod === 'bank_transfer'
                      ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" /> Bank/Cheque
                </button>
                {mode === 'partial_payment' && depositBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod('store_credit');
                      if (!amount || parseFloat(amount) > depositBalance) {
                        setAmount(String(Math.min(depositBalance, selectedInvoice?.balanceDue || currentDebt || depositBalance)));
                      }
                    }}
                    className={`py-2.5 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1 cursor-pointer ${
                      paymentMethod === 'store_credit'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5" /> Use Deposit
                  </button>
                )}
              </div>
            </div>

            {paymentMethod === 'mpesa' && (
              <button
                type="button"
                onClick={() => setShowMpesaPrompt(true)}
                className="w-full py-2.5 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Prompt Customer M-Pesa Phone (STK Push)</span>
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Reference / M-Pesa Code</label>
                <input
                  type="text"
                  placeholder="e.g. UJK891PQ2"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value.toUpperCase())}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 font-mono text-slate-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Notes / Purpose</label>
                <input
                  type="text"
                  placeholder={mode === 'deposit' ? 'e.g. Prepayment / Layaway deposit' : 'e.g. 2nd installment'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 outline-none"
                />
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <div>
                Recorded by: <strong className="text-slate-200">{currentUser.name}</strong>
              </div>
              <div>
                {mode === 'deposit'
                  ? 'Advance deposits credit the customer wallet immediately (can be used later at POS checkout or to offset credit debt) and log Cash In.'
                  : 'Partial payments reduce invoice balance due & customer debt immediately and log Cash In (unless paid from existing Deposit Wallet).'}
              </div>
            </div>
          </form>
        </div>

        {/* Sticky Action Footer */}
        <div className="sticky bottom-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-4 sm:px-6 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-xs sm:text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="customer-deposit-payment-form"
            className={`flex-1 sm:flex-none px-5 py-2.5 text-white rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg cursor-pointer ${
              mode === 'partial_payment'
                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/25'
                : 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/25'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{mode === 'deposit' ? 'Save Advance Deposit' : 'Record Payment / Save'}</span>
          </button>
        </div>

        <MpesaPromptModal
          isOpen={showMpesaPrompt}
          onClose={() => setShowMpesaPrompt(false)}
          amount={parseFloat(amount) || 0}
          initialPhone={customer.phone && customer.phone !== 'N/A' ? customer.phone : ''}
          customerName={customer.name}
          accountReference={customer.name}
          onPaymentSuccess={(receiptCode) => {
            setReferenceNo(receiptCode);
            setShowMpesaPrompt(false);
          }}
        />

        {customers && onSelectCustomer && (
          <SearchableCustomerPickerModal
            isOpen={showCustomerPicker}
            onClose={() => setShowCustomerPicker(false)}
            customers={customers}
            selectedCustomerId={customer.id}
            onSelectCustomer={(cust) => onSelectCustomer(cust)}
            onAddCustomer={onAddCustomer}
            title="Select Customer (Payment-In)"
          />
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
