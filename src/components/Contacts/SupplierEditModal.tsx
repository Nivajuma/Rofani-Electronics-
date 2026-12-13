import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, ArrowLeft, Building2, Phone, Mail, MapPin, FileText, CreditCard, Layers, Smartphone, ShieldCheck, Clipboard, Trash2, AlertTriangle } from 'lucide-react';
import { Supplier } from '../../types';
import {
  isContactPickerSupported,
  pickFromDevicePhonebook,
  parseContactFile,
  parseRawTextContacts,
} from '../../utils/phoneContacts';
import { useCurrency } from '../../utils/currency';
import { findDuplicateSupplier } from '../../utils/deduplicate';

interface SupplierEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  supplier: Supplier | null;
  suppliers?: Supplier[];
  onSave: (supplier: Supplier) => void;
  onDeleteSupplier?: (supplier: Supplier) => void;
  onSelectExistingSupplier?: (supplier: Supplier) => void;
}

export const SupplierEditModal: React.FC<SupplierEditModalProps> = ({
  isOpen,
  onClose,
  supplier,
  suppliers = [],
  onSave,
  onDeleteSupplier,
  onSelectExistingSupplier,
}) => {
  const { formatMoney } = useCurrency();
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [kraPin, setKraPin] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('Net 30 Days');
  const [bankDetails, setBankDetails] = useState('');
  const [categorySpecialty, setCategorySpecialty] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [phonebookNotice, setPhonebookNotice] = useState<string>('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePickFromPhonebook = async () => {
    setPhonebookNotice('');
    if (isContactPickerSupported()) {
      try {
        const picked = await pickFromDevicePhonebook(false);
        if (picked.length > 0) {
          const c = picked[0];
          setName(c.company || c.name || name);
          setContactPerson(c.company ? c.name : 'Account Manager');
          if (c.phone && c.phone !== 'N/A') setPhone(c.phone);
          if (c.email) setEmail(c.email);
          if (c.address) setAddress(c.address);
          setPhonebookNotice(`✨ Auto-filled supplier details for ${c.name} from phone book!`);
          setTimeout(() => setPhonebookNotice(''), 4000);
        }
      } catch {
        setPhonebookNotice('📱 Select your phone contacts file (.vcf / .csv) to auto-fill.');
        fileInputRef.current?.click();
      }
    } else {
      setPhonebookNotice('📱 Select your phone contacts file (.vcf / .csv) to auto-fill.');
      fileInputRef.current?.click();
    }
  };

  const handleVcfSingleContactUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseContactFile(text);
      if (parsed.length > 0) {
        const c = parsed[0];
        setName(c.company || c.name || name);
        setContactPerson(c.company ? c.name : 'Account Manager');
        if (c.phone && c.phone !== 'N/A') setPhone(c.phone);
        if (c.email) setEmail(c.email);
        if (c.address) setAddress(c.address);
        setPhonebookNotice(`✨ Imported supplier ${c.name} from contacts file!`);
        setTimeout(() => setPhonebookNotice(''), 4000);
      } else {
        setPhonebookNotice('No valid contact found in file.');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleQuickPasteSubmit = () => {
    if (!pasteInput.trim()) return;
    const parsed = parseRawTextContacts(pasteInput);
    if (parsed.length > 0) {
      const c = parsed[0];
      if (c.company) setName(c.company);
      else if (c.name && c.name !== 'Contact 1') setName(c.name);
      if (c.name) setContactPerson(c.name);
      if (c.phone && c.phone !== 'N/A') setPhone(c.phone);
      if (c.email) setEmail(c.email);
      if (c.address) setAddress(c.address);
      setPhonebookNotice(`✨ Extracted ${c.name || 'supplier'} from pasted info!`);
      setShowPasteBox(false);
      setPasteInput('');
      setTimeout(() => setPhonebookNotice(''), 4000);
    } else {
      setPhonebookNotice('Could not extract supplier name or phone from pasted text.');
    }
  };

  useEffect(() => {
    if (supplier) {
      setName(supplier.name || '');
      setContactPerson(supplier.contactPerson || '');
      setPhone(supplier.phone || '');
      setEmail(supplier.email || '');
      setAddress(supplier.address || '');
      setKraPin(supplier.kraPin || '');
      setPaymentTerms(supplier.paymentTerms || 'Net 30 Days');
      setBankDetails(supplier.bankDetails || '');
      setCategorySpecialty(supplier.categorySpecialty || '');
      setNotes(supplier.notes || '');
    } else {
      setName('');
      setContactPerson('');
      setPhone('+254 ');
      setEmail('');
      setAddress('');
      setKraPin('');
      setPaymentTerms('Net 30 Days');
      setBankDetails('');
      setCategorySpecialty('');
      setNotes('');
    }
    setErrors({});
  }, [supplier, isOpen]);

  const duplicateSupplierMatch = useMemo(() => {
    if (!isOpen || !suppliers || suppliers.length === 0) return null;
    if (!name.trim() && !phone.trim()) return null;
    return findDuplicateSupplier(
      { id: supplier?.id, name, phone },
      suppliers,
      supplier?.id
    );
  }, [isOpen, suppliers, supplier?.id, name, phone]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: { name?: string; phone?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Supplier company name is required';
    }

    if (duplicateSupplierMatch) {
      newErrors.name = `Supplier "${duplicateSupplierMatch.existingRecord.name}" (${duplicateSupplierMatch.existingRecord.phone}) already exists — ${duplicateSupplierMatch.matchReason}.`;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const updatedSupplier: Supplier = {
      id: supplier ? supplier.id : `sup-${Date.now()}`,
      name: name.trim(),
      contactPerson: contactPerson.trim() || 'General Sales',
      phone: phone.trim() || 'N/A',
      email: email.trim() || 'info@supplier.co.ke',
      address: address.trim() || 'Nairobi, Kenya',
      totalSuppliedValue: supplier ? supplier.totalSuppliedValue : 0,
      currentBalanceDue: supplier ? supplier.currentBalanceDue : 0,
      kraPin: kraPin.trim() ? kraPin.trim().toUpperCase() : undefined,
      paymentTerms: paymentTerms.trim(),
      bankDetails: bankDetails.trim() || undefined,
      categorySpecialty: categorySpecialty.trim() || undefined,
      notes: notes.trim() || undefined,
      updatedAt: new Date().toISOString().slice(0, 10),
      createdAt: supplier?.createdAt || new Date().toISOString().slice(0, 10),
    };

    onSave(updatedSupplier);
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
        aria-label={supplier ? 'Edit Supplier Profile' : 'Add New Supplier / Vendor'}
        className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-xl w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl relative overflow-hidden text-slate-100"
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
              <h3 className="font-bold text-base sm:text-lg text-slate-100 truncate">
                {supplier ? 'Edit Supplier Profile' : 'Add New Supplier / Vendor'}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                Configure vendor accounts, procurement terms, and banking details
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
          {/* Hidden file input for contacts file */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".vcf,.vcard,.csv,.txt,text/vcard,text/csv,text/plain"
            onChange={handleVcfSingleContactUpload}
            className="hidden"
          />

          {/* Quick Phonebook Contact Picker Banner */}
          <div className="p-3 bg-indigo-950/40 border border-indigo-900/60 rounded-2xl space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="text-[11px] text-slate-300">
                  Have this vendor or supplier in your phone contacts?
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handlePickFromPhonebook}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/20 active:scale-95 cursor-pointer"
                  title="Auto-fill company, contact person, phone, and email from phone contacts file (.vcf / .csv) or phone book"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>📱 Phone Contacts / File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasteBox(!showPasteBox)}
                  className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-medium transition flex items-center justify-center gap-1 cursor-pointer"
                  title="Paste supplier company name and phone from clipboard"
                >
                  <Clipboard className="w-3.5 h-3.5 text-indigo-400" />
                  <span>📋 Paste Info</span>
                </button>
              </div>
            </div>

            {/* Quick Paste Inline Box */}
            {showPasteBox && (
              <div className="pt-2 border-t border-indigo-900/40 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Paste here: e.g. Safari Distributors 0722334455 supply@safari.co.ke"
                    value={pasteInput}
                    onChange={(e) => setPasteInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickPasteSubmit();
                      }
                    }}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleQuickPasteSubmit}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition"
                  >
                    Auto-Fill
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox(false)}
                    className="px-2 py-1.5 bg-slate-800 text-slate-400 hover:text-slate-200 text-xs rounded-xl"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  💡 Tip: Copy any contact from WhatsApp, SMS, or Phone Contacts and paste here to auto-fill.
                </p>
              </div>
            )}
          </div>

          {phonebookNotice && (
            <div className="text-xs font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-900 px-3 py-2 rounded-xl flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{phonebookNotice}</span>
            </div>
          )}

          <form id="supplier-edit-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
          {duplicateSupplierMatch && (
            <div className="bg-amber-950/75 border border-amber-500/60 rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5 text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-extrabold text-amber-200">
                    Duplicate Supplier Blocked ({duplicateSupplierMatch.matchReason})
                  </p>
                  <p className="text-[11px] text-amber-100/90">
                    Existing Vendor: <span className="font-bold text-white">{duplicateSupplierMatch.existingRecord.name}</span>
                    {' • '}Phone: <span className="font-mono">{duplicateSupplierMatch.existingRecord.phone}</span>
                    {' • '}Balance: <span className="font-mono">{formatMoney(duplicateSupplierMatch.existingRecord.currentBalanceDue || 0)}</span>
                  </p>
                </div>
              </div>
              {onSelectExistingSupplier && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectExistingSupplier(duplicateSupplierMatch.existingRecord);
                    onClose();
                  }}
                  className="w-full sm:w-auto px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                >
                  Open Existing Supplier
                </button>
              )}
            </div>
          )}

          {/* Company Name & Contact Person */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Company / Supplier Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Apex Electronics Nairobi"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
              />
              {errors.name && <p className="text-rose-400 text-[10px] mt-1">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Contact Person / Agent</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="e.g. Michael Green (Account Manager)"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
              />
            </div>
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Phone Number (Order Desk)</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none font-mono transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="orders@supplier.co.ke"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Physical Address & KRA Tax PIN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Warehouse / Office Location
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Luthuli Avenue, Nairobi CBD"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                KRA Tax PIN (VAT / E-TIMS)
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={kraPin}
                  onChange={(e) => setKraPin(e.target.value)}
                  placeholder="e.g. P051234567X"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none uppercase font-mono transition"
                />
              </div>
            </div>
          </div>

          {/* Payment Terms & Category Specialty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Payment Credit Terms</label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 outline-none transition"
              >
                <option value="Cash on Delivery (COD)">Cash on Delivery (COD)</option>
                <option value="Net 7 Days">Net 7 Days</option>
                <option value="Net 14 Days">Net 14 Days</option>
                <option value="Net 15 Days">Net 15 Days</option>
                <option value="Net 30 Days">Net 30 Days</option>
                <option value="Net 60 Days">Net 60 Days</option>
                <option value="100% Advance Payment">100% Advance Payment</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Category / Specialty Line</label>
              <div className="relative">
                <Layers className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={categorySpecialty}
                  onChange={(e) => setCategorySpecialty(e.target.value)}
                  placeholder="e.g. Audio, Cables & Power Banks"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Banking / M-Pesa Remittance Info */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Bank Account / M-Pesa Paybill / Till Details
            </label>
            <div className="relative">
              <CreditCard className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={bankDetails}
                onChange={(e) => setBankDetails(e.target.value)}
                placeholder="e.g. Equity Bank - Acc #0180293847291 (Paybill 247247 Acc 0180293)"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Notes & Procurement Details</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Minimum order size is 20 units, delivers on Tuesdays..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition resize-none"
            />
          </div>

          </form>
        </div>

        {/* Sticky Footer */}
        <div className="sticky bottom-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 px-4 sm:px-6 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2.5">
          {supplier && onDeleteSupplier ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onDeleteSupplier(supplier);
              }}
              className="px-3 py-2.5 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/80 rounded-xl transition font-bold flex items-center gap-1.5 cursor-pointer text-xs shrink-0"
            >
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span className="hidden sm:inline">Delete Supplier</span>
              <span className="sm:hidden">Delete</span>
            </button>
          ) : <div />}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition font-semibold text-xs sm:text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="supplier-edit-form"
              disabled={Boolean(duplicateSupplierMatch)}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl transition font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/20 cursor-pointer"
            >
              {supplier ? 'Save Supplier' : 'Register Supplier'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
