import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Phone,
  Plus,
  Search,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { Customer } from '../../types';
import { findDuplicateCustomer } from '../../utils/deduplicate';
import { useCurrency } from '../../utils/currency';

export interface CustomerPickerTopOption {
  id: string;
  label: string;
  subtitle?: string;
}

interface SearchableCustomerPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  selectedCustomerId?: string;
  onSelectCustomer: (customer: Customer) => void;
  onAddCustomer?: (customer: Customer) => void;
  canAddCustomer?: boolean;
  title?: string;
  extraTopOption?: CustomerPickerTopOption;
  onSelectExtraTopOption?: () => void;
  isExtraTopOptionSelected?: boolean;
  pinWalkIn?: boolean;
  maxRenderCount?: number;
}

const isWalkInCustomer = (c: Customer): boolean =>
  c.id === 'cust-1' ||
  c.id === 'cust-walkin' ||
  /^walk[-\s]?in(\s+customer)?$/i.test((c.name || '').trim());

const normalizeSearchDigits = (val?: string | null): string => {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 10) {
    return `0${digits.slice(3)}`;
  }
  return digits;
};

export const SearchableCustomerPickerModal: React.FC<SearchableCustomerPickerModalProps> = ({
  isOpen,
  onClose,
  customers,
  selectedCustomerId,
  onSelectCustomer,
  onAddCustomer,
  canAddCustomer = true,
  title = 'Select Customer',
  extraTopOption,
  onSelectExtraTopOption,
  isExtraTopOptionSelected = false,
  pinWalkIn = true,
  maxRenderCount = 80,
}) => {
  const { formatMoney } = useCurrency();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const newNameInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [quickAddError, setQuickAddError] = useState('');

  // Reset & auto-focus search input whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setShowQuickAdd(false);
    setNewName('');
    setNewPhone('');
    setQuickAddError('');

    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const walkInCustomer = useMemo(
    () => (pinWalkIn ? customers.find((c) => isWalkInCustomer(c)) || null : null),
    [customers, pinWalkIn]
  );

  const { visibleCustomers, totalMatches } = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const qDigits = normalizeSearchDigits(trimmed);

    const others: Customer[] = [];
    for (let i = 0; i < customers.length; i++) {
      const c = customers[i];
      if (walkInCustomer && c.id === walkInCustomer.id) continue;

      if (!trimmed) {
        others.push(c);
        continue;
      }

      const nameMatch = (c.name || '').toLowerCase().includes(trimmed);
      const rawPhone = (c.phone || '').toLowerCase();
      const phoneTextMatch = rawPhone.includes(trimmed);
      const phoneDigitsMatch =
        qDigits.length >= 2 &&
        (normalizeSearchDigits(c.phone).includes(qDigits) ||
          rawPhone.replace(/\D/g, '').includes(trimmed.replace(/\D/g, '')));

      if (nameMatch || phoneTextMatch || phoneDigitsMatch) {
        others.push(c);
      }
    }

    const list: Customer[] = [];
    if (walkInCustomer) {
      // Pin Walk-in Customer at the top when search is blank or matches walk-in
      const walkInMatchesQuery =
        !trimmed ||
        (walkInCustomer.name || '').toLowerCase().includes(trimmed) ||
        (walkInCustomer.phone || '').toLowerCase().includes(trimmed);
      if (walkInMatchesQuery || others.length === 0) {
        list.push(walkInCustomer);
      }
    }

    const total = list.length + others.length;
    const remainingSlots = Math.max(0, maxRenderCount - list.length);
    for (let i = 0; i < Math.min(others.length, remainingSlots); i++) {
      list.push(others[i]);
    }

    return {
      visibleCustomers: list,
      totalMatches: total,
    };
  }, [customers, query, walkInCustomer, maxRenderCount]);

  const duplicateMatch = useMemo(() => {
    if (!showQuickAdd) return null;
    if (!newName.trim() && !newPhone.trim()) return null;
    return findDuplicateCustomer({ name: newName, phone: newPhone }, customers);
  }, [showQuickAdd, newName, newPhone, customers]);

  const handleOpenQuickAdd = () => {
    const q = query.trim();
    const digitsOnly = q.replace(/[^\d+]/g, '');
    if (q && digitsOnly.length >= 6 && /^\+?[\d\s\-()]+$/.test(q)) {
      setNewPhone(q);
      setNewName('');
    } else if (q) {
      setNewName(q);
      setNewPhone('');
    } else {
      setNewName('');
      setNewPhone('');
    }
    setQuickAddError('');
    setShowQuickAdd(true);
    window.setTimeout(() => {
      newNameInputRef.current?.focus();
    }, 40);
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanPhone = newPhone.trim();
    if (!cleanName) {
      setQuickAddError('Enter customer name.');
      return;
    }

    const dup = findDuplicateCustomer({ name: cleanName, phone: cleanPhone }, customers);
    if (dup) {
      setQuickAddError(
        `Customer "${dup.existingRecord.name}" (${dup.existingRecord.phone}) already exists (${dup.matchReason}).`
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const created: Customer = {
      id: `cust-${Date.now()}`,
      name: cleanName,
      phone: cleanPhone || 'N/A',
      totalPurchases: 0,
      currentBalanceDue: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (onAddCustomer) {
      onAddCustomer(created);
    }
    onSelectCustomer(created);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header & Search Input */}
        <div className="sticky top-0 z-10 bg-slate-900 border-b border-slate-700 p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 shrink-0">
                <UserIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                  {title}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {customers.length.toLocaleString()} total customer{customers.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close customer selector"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer by name or phone..."
              className="w-full bg-slate-800 border border-slate-700 focus:border-sky-500 rounded-xl pl-10 pr-9 py-2.5 text-sm text-white placeholder-slate-400 outline-none transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canAddCustomer && onAddCustomer && !showQuickAdd && (
            <button
              type="button"
              onClick={handleOpenQuickAdd}
              className="w-full py-2.5 px-3 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 hover:text-white text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-sky-400" />
              <span>+ Add New Customer</span>
            </button>
          )}
        </div>

        {/* Inline Quick + Add New Customer Form */}
        {showQuickAdd && onAddCustomer && (
          <form
            onSubmit={handleQuickAddSubmit}
            className="bg-slate-800/80 border-b border-slate-700 p-4 space-y-3 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-sky-300 flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Quick Add New Customer
              </span>
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Back to Search
              </button>
            </div>

            {duplicateMatch && (
              <div className="bg-amber-950/75 border border-amber-500/60 rounded-xl p-2.5 text-xs space-y-2">
                <div className="flex items-start gap-2 text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-bold">
                      Existing match ({duplicateMatch.matchReason})
                    </div>
                    <div className="text-[11px] text-amber-100/90">
                      {duplicateMatch.existingRecord.name} • {duplicateMatch.existingRecord.phone}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectCustomer(duplicateMatch.existingRecord);
                    onClose();
                  }}
                  className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                >
                  Select Existing Customer
                </button>
              </div>
            )}

            {quickAddError && !duplicateMatch && (
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-xs text-rose-200">
                {quickAddError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Customer Name *
                </label>
                <input
                  ref={newNameInputRef}
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setQuickAddError('');
                  }}
                  placeholder="e.g. Amina Hassan"
                  className="w-full bg-slate-900 border border-slate-700 focus:border-sky-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => {
                    setNewPhone(e.target.value);
                    setQuickAddError('');
                  }}
                  placeholder="e.g. 0712 345 678"
                  className="w-full bg-slate-900 border border-slate-700 focus:border-sky-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(duplicateMatch)}
                className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition"
              >
                Save &amp; Select Customer
              </button>
            </div>
          </form>
        )}

        {/* Scrollable Customer List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[240px]">
          {extraTopOption && onSelectExtraTopOption && (
            <button
              type="button"
              onClick={() => {
                onSelectExtraTopOption();
                onClose();
              }}
              className={`w-full text-left px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-3 transition cursor-pointer ${
                isExtraTopOptionSelected
                  ? 'bg-sky-600/20 border-sky-500 text-white'
                  : 'bg-slate-800/90 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold flex items-center gap-2">
                  <span className="truncate">{extraTopOption.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/30 text-[10px] font-bold text-sky-300 shrink-0">
                    Pinned
                  </span>
                </div>
                {extraTopOption.subtitle && (
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {extraTopOption.subtitle}
                  </div>
                )}
              </div>
              {isExtraTopOptionSelected && (
                <Check className="w-4 h-4 text-sky-400 shrink-0" />
              )}
            </button>
          )}

          {visibleCustomers.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <UserIcon className="w-8 h-8 text-slate-600 mx-auto" />
              <div>
                <p className="text-sm font-bold text-slate-300">
                  No customers match &ldquo;{query}&rdquo;
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Try another name or phone number, or add them right now.
                </p>
              </div>
              {canAddCustomer && onAddCustomer && (
                <button
                  type="button"
                  onClick={handleOpenQuickAdd}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Add &ldquo;{query.trim() || 'New Customer'}&rdquo;</span>
                </button>
              )}
            </div>
          ) : (
            visibleCustomers.map((c) => {
              const isSelected = !isExtraTopOptionSelected && selectedCustomerId === c.id;
              const isWalkIn = isWalkInCustomer(c);
              const debt = Math.max(0, Number(c.currentBalanceDue ?? c.debtBalance ?? 0) || 0);
              const deposit = Math.max(0, Number(c.depositBalance ?? 0) || 0);
              const hasPhone = Boolean(c.phone && c.phone.trim() && c.phone.trim() !== 'N/A');

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCustomer(c);
                    onClose();
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 transition cursor-pointer ${
                    isSelected
                      ? 'bg-sky-600/20 border-sky-500 text-white'
                      : isWalkIn
                      ? 'bg-slate-800/95 hover:bg-slate-800 border-slate-700 text-slate-100'
                      : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs sm:text-sm font-bold truncate">{c.name}</span>
                      {isWalkIn && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/30 text-[10px] font-bold text-sky-300 shrink-0">
                          Pinned
                        </span>
                      )}
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                      <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                      <span>{hasPhone ? c.phone : 'No phone'}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {debt > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-mono font-bold">
                        Debt: {formatMoney(debt)}
                      </span>
                    )}
                    {deposit > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-mono font-bold">
                        Credit: {formatMoney(deposit)}
                      </span>
                    )}
                    {debt <= 0 && deposit <= 0 && !isWalkIn && (
                      <span className="text-[10px] text-slate-500 font-semibold">
                        Clear
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Sticky Footer */}
        <div className="bg-slate-900 border-t border-slate-700 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-400 truncate">
            {totalMatches > visibleCustomers.length
              ? `Showing ${visibleCustomers.length} of ${totalMatches.toLocaleString()} matches — type to narrow`
              : `${totalMatches.toLocaleString()} customer${totalMatches === 1 ? '' : 's'} shown`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 hover:text-white transition cursor-pointer shrink-0"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
