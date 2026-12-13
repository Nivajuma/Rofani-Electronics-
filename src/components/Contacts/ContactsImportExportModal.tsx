import React, { useState } from 'react';
import { X, Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle, Users, Building2, Smartphone } from 'lucide-react';
import { Customer, Supplier } from '../../types';
import { useExportShareLock, downloadBlobFile } from '../../utils/useExportShareLock';
import { DownProgressLabel } from '../Common/ExportShareBar';
import { findDuplicateCustomer, findDuplicateSupplier } from '../../utils/deduplicate';

interface ContactsImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: 'customers' | 'suppliers';
  customers: Customer[];
  suppliers: Supplier[];
  onImportCustomers: (newCustomers: Customer[]) => void;
  onImportSuppliers: (newSuppliers: Supplier[]) => void;
  onOpenPhonebook?: () => void;
}

export const ContactsImportExportModal: React.FC<ContactsImportExportModalProps> = ({
  isOpen,
  onClose,
  targetType,
  customers,
  suppliers,
  onImportCustomers,
  onImportSuppliers,
  onOpenPhonebook,
}) => {
  const [csvText, setCsvText] = useState('');
  const [importSummary, setImportSummary] = useState<{ count: number; sample: string[] } | null>(null);
  const [error, setError] = useState('');
  const { isBusy: isExportBusy, isActionActive, runLockedAction } = useExportShareLock();

  if (!isOpen) return null;

  const isCust = targetType === 'customers';

  // Sample CSV template generator
  const getSampleTemplate = () => {
    if (isCust) {
      return `Name,Phone,Email,Address,KRA_PIN,Credit_Limit,Customer_Type,Notes\nJane Doe,+254 712 345678,jane@example.com,Nairobi Kilimani,A009182736K,20000,VIP,Preferred shopper\nAcme Ltd,+254 722 111222,orders@acme.co.ke,Industrial Area,P051234567X,50000,Corporate,Wholesale orders`;
    } else {
      return `Company_Name,Contact_Person,Phone,Email,Address,KRA_PIN,Payment_Terms,Bank_Details,Category,Notes\nNairobi Tech Hub,Kevin Omondi,+254 722 333444,sales@techhub.co.ke,CBD Kimathi St,P059998881A,Net 30 Days,Equity Bank #018029384,Electronics,Deliveries on Wed`;
    }
  };

  const handleDownloadSample = () =>
    runLockedAction('template', () => {
      const csvContent = getSampleTemplate();
      downloadBlobFile(csvContent, `${targetType}_template.csv`);
    });

  const handleExportFullCSV = () =>
    runLockedAction('excel', () => {
      let csv = '';
      if (isCust) {
        csv = 'Name,Phone,Email,Address,KRA_PIN,Credit_Limit,Total_Purchases,Balance_Due,Customer_Type,Notes\n';
        customers.forEach((c) => {
          csv += `"${c.name}","${c.phone}","${c.email || ''}","${c.address || ''}","${c.kraPin || ''}",${c.creditLimit || 0},${c.totalPurchases},${c.currentBalanceDue},"${c.customerType || 'Individual'}","${(c.notes || '').replace(/"/g, '""')}"\n`;
        });
      } else {
        csv = 'Company_Name,Contact_Person,Phone,Email,Address,KRA_PIN,Payment_Terms,Total_Supplied,Balance_Due,Bank_Details,Category,Notes\n';
        suppliers.forEach((s) => {
          csv += `"${s.name}","${s.contactPerson}","${s.phone}","${s.email}","${s.address}","${s.kraPin || ''}","${s.paymentTerms || ''}",${s.totalSuppliedValue},${s.currentBalanceDue || 0},"${(s.bankDetails || '').replace(/"/g, '""')}","${s.categorySpecialty || ''}","${(s.notes || '').replace(/"/g, '""')}"\n`;
        });
      }

      downloadBlobFile(csv, `${targetType}_export_${new Date().toISOString().slice(0, 10)}.csv`);
    });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setCsvText(text);
      parsePreview(text);
    };
    reader.readAsText(file);
  };

  const parsePreview = (raw: string) => {
    try {
      const lines = raw.trim().split('\n').filter((l) => l.trim().length > 0);
      if (lines.length <= 1) {
        setError('CSV file appears to be empty or has only header row.');
        setImportSummary(null);
        return;
      }

      const rowsCount = lines.length - 1;
      const sampleNames = lines.slice(1, 4).map((l) => l.split(',')[0].replace(/"/g, ''));
      setImportSummary({ count: rowsCount, sample: sampleNames });
      setError('');
    } catch (err) {
      setError('Could not parse CSV content. Please check format.');
    }
  };

  const handleExecuteImport = () => {
    if (!csvText.trim()) {
      setError('Please paste CSV text or select a file first.');
      return;
    }

    const lines = csvText.trim().split('\n').filter((l) => l.trim().length > 0);
    if (lines.length <= 1) {
      setError('CSV requires at least one data row.');
      return;
    }

    // Parse simple CSV rows
    const dataRows = lines.slice(1);
    if (isCust) {
      const parsedCustomers: Customer[] = [];
      dataRows.forEach((line, idx) => {
        const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
        if (parts[0]) {
          parsedCustomers.push({
            id: `cust-imp-${Date.now()}-${idx}`,
            name: parts[0],
            phone: parts[1] || 'N/A',
            email: parts[2] || undefined,
            address: parts[3] || undefined,
            kraPin: parts[4] || undefined,
            creditLimit: parts[5] ? parseFloat(parts[5]) : undefined,
            totalPurchases: 0,
            currentBalanceDue: 0,
            customerType: (parts[6] as any) || 'Individual',
            notes: parts[7] || undefined,
            createdAt: new Date().toISOString().slice(0, 10),
          });
        }
      });

      if (parsedCustomers.length === 0) {
        setError('No valid customer records could be extracted.');
        return;
      }

      const acceptedCustomers: Customer[] = [...customers];
      const uniqueCustomers: Customer[] = [];
      let skippedDuplicates = 0;
      parsedCustomers.forEach((cust) => {
        if (findDuplicateCustomer(cust, acceptedCustomers)) {
          skippedDuplicates += 1;
        } else {
          acceptedCustomers.push(cust);
          uniqueCustomers.push(cust);
        }
      });

      if (uniqueCustomers.length === 0) {
        setError(`All ${parsedCustomers.length} row(s) already exist in store customers (${skippedDuplicates} duplicate(s) blocked).`);
        return;
      }

      onImportCustomers(uniqueCustomers);
      setImportSummary({
        count: uniqueCustomers.length,
        sample: uniqueCustomers.slice(0, 3).map((c) => c.name),
      });
      setError(
        skippedDuplicates > 0
          ? `Imported ${uniqueCustomers.length} new customer(s); skipped ${skippedDuplicates} duplicate(s).`
          : ''
      );
      onClose();
    } else {
      const parsedSuppliers: Supplier[] = [];
      dataRows.forEach((line, idx) => {
        const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
        if (parts[0]) {
          parsedSuppliers.push({
            id: `sup-imp-${Date.now()}-${idx}`,
            name: parts[0],
            contactPerson: parts[1] || 'Sales Rep',
            phone: parts[2] || 'N/A',
            email: parts[3] || 'info@supplier.co.ke',
            address: parts[4] || 'Nairobi, Kenya',
            kraPin: parts[5] || undefined,
            paymentTerms: parts[6] || 'Net 30 Days',
            bankDetails: parts[7] || undefined,
            totalSuppliedValue: 0,
            currentBalanceDue: 0,
            categorySpecialty: parts[8] || undefined,
            notes: parts[9] || undefined,
            createdAt: new Date().toISOString().slice(0, 10),
          });
        }
      });

      if (parsedSuppliers.length === 0) {
        setError('No valid supplier records could be extracted.');
        return;
      }

      const acceptedSuppliers: Supplier[] = [...suppliers];
      const uniqueSuppliers: Supplier[] = [];
      let skippedDuplicates = 0;
      parsedSuppliers.forEach((sup) => {
        if (findDuplicateSupplier(sup, acceptedSuppliers)) {
          skippedDuplicates += 1;
        } else {
          acceptedSuppliers.push(sup);
          uniqueSuppliers.push(sup);
        }
      });

      if (uniqueSuppliers.length === 0) {
        setError(`All ${parsedSuppliers.length} row(s) already exist in store suppliers (${skippedDuplicates} duplicate(s) blocked).`);
        return;
      }

      onImportSuppliers(uniqueSuppliers);
      setImportSummary({
        count: uniqueSuppliers.length,
        sample: uniqueSuppliers.slice(0, 3).map((s) => s.name),
      });
      setError(
        skippedDuplicates > 0
          ? `Imported ${uniqueSuppliers.length} new supplier(s); skipped ${skippedDuplicates} duplicate(s).`
          : ''
      );
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl max-w-xl w-full h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] flex flex-col shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg text-slate-100">
                Bulk Import &amp; Export ({isCust ? 'Customers' : 'Suppliers'})
              </h3>
              <p className="text-xs text-slate-400">
                Sync directories using standard Excel / CSV spreadsheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-4 pb-32 sm:pb-6 space-y-4 text-xs">
          {/* Quick Import from Phonebook Banner */}
          {onOpenPhonebook && (
            <div className="p-3.5 bg-gradient-to-r from-sky-950/70 to-indigo-950/70 border border-sky-800/60 rounded-2xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-slate-100 text-xs">
                    Direct Phone Book Contacts Import
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate">
                    Tap to open your phone's contact picker or upload a .vcf file
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPhonebook();
                }}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-md shadow-sky-600/20 cursor-pointer active:scale-95"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Open Phone Book</span>
              </button>
            </div>
          )}

          {/* Quick Export Cards */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleExportFullCSV}
              disabled={isExportBusy}
              aria-busy={isActionActive('excel')}
              className="p-3 bg-slate-950 hover:bg-slate-800 disabled:opacity-60 border border-slate-800 hover:border-slate-700 rounded-2xl text-left transition flex items-center gap-3 cursor-pointer disabled:cursor-not-allowed"
            >
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-slate-200 block">
                  {isActionActive('excel') ? <DownProgressLabel text="Excel..." /> : 'Export to CSV'}
                </span>
                <span className="text-[10px] text-slate-400">Download current data ({isCust ? customers.length : suppliers.length} records)</span>
              </div>
            </button>

            <button
              type="button"
              onClick={handleDownloadSample}
              disabled={isExportBusy}
              aria-busy={isActionActive('template')}
              className="p-3 bg-slate-950 hover:bg-slate-800 disabled:opacity-60 border border-slate-800 hover:border-slate-700 rounded-2xl text-left transition flex items-center gap-3 cursor-pointer disabled:cursor-not-allowed"
            >
              <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-slate-200 block">
                  {isActionActive('template') ? <DownProgressLabel text="CSV..." /> : 'Sample Template'}
                </span>
                <span className="text-[10px] text-slate-400">Download clean import template</span>
              </div>
            </button>
          </div>

          {/* Import Upload Section */}
          <div className="pt-2">
            <label className="block text-slate-300 font-semibold mb-1.5">
              Upload CSV File or Paste Raw CSV Text
            </label>
            <div className="border-2 border-dashed border-slate-800 hover:border-sky-500/50 rounded-2xl p-4 text-center transition bg-slate-950/60">
              <Upload className="w-6 h-6 text-slate-500 mx-auto mb-1.5" />
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-400 file:mr-4 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-sky-600 file:text-white hover:file:bg-sky-500 cursor-pointer"
              />
            </div>
          </div>

          <div>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                parsePreview(e.target.value);
              }}
              placeholder="Or paste CSV rows directly here..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl p-3 text-slate-100 font-mono text-[11px] placeholder-slate-600 outline-none transition"
            />
          </div>

          {error && <p className="text-rose-400 text-[11px] font-semibold">{error}</p>}

          {importSummary && (
            <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl text-emerald-300 flex items-center justify-between">
              <div>
                <span className="font-bold block">
                  Found {importSummary.count} valid row{importSummary.count > 1 ? 's' : ''} to import
                </span>
                <span className="text-[10px] text-emerald-400/80">
                  Sample: {importSummary.sample.join(', ')}...
                </span>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            </div>
          )}

        </div>

        {/* Sticky Action Buttons */}
        <div className="sticky bottom-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md px-4 sm:px-6 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition font-semibold text-xs sm:text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExecuteImport}
            className="flex-1 sm:flex-none px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl transition font-bold text-xs sm:text-sm shadow-lg shadow-sky-600/20 cursor-pointer"
          >
            Import {isCust ? 'Customers' : 'Suppliers'}
          </button>
        </div>
      </div>
    </div>
  );
};
