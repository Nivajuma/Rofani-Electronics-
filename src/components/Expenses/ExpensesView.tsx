import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DollarSign, Plus, Calendar, Tag, CreditCard, Trash2, X, TrendingDown, RefreshCw, Clock, Repeat, Sparkles, AlertTriangle, CheckCircle2, ShieldAlert, Settings2, Mic, MicOff, ChevronRight, RotateCcw } from 'lucide-react';
import { BankAccount, Expense, PaymentMethod, User, RecurringFrequency } from '../../types';
import { detectDuplicateExpenses, deduplicateExpenses, processDueRecurringExpenses, computeNextDueDate } from '../../utils/deduplicate';
import {
  canAddDailyExpensePermission,
  canViewOwnExpensesPermission,
  canViewAllExpensesPermission,
  canEditOrDeleteExpensesPermission,
  isExpenseRecordedByUser,
  isShopOwnerRole,
} from '../../utils/permissions';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { MonthlyExpenseCategoryChart } from './MonthlyExpenseCategoryChart';
import { ExpenseCategoryManagerModal } from './ExpenseCategoryManagerModal';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  cleanExpenseCategoryName,
  formatExpenseCategoryLabel,
  getExpenseCategoryComparisonKey,
  getExpenseCategoryStyle,
  mergeWithObservedExpenseCategories,
  useExpenseCategories,
} from '../../utils/expenseCategories';
import { useI18n } from '../../utils/i18n';
import { useCurrency } from '../../utils/currency';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';

interface ExpensesViewProps {
  expenses: Expense[];
  currentUser: User;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onBatchUpdateExpenses?: (expenses: Expense[]) => void;
  onOpenAuditLogs?: () => void;
  allUsers?: User[];
  activeStoreId?: string;
  onSaveExpenseCategories?: (categories: string[]) => void;
  onRenameExpenseCategory?: (oldName: string, newName: string, updatePastRecords: boolean) => void;
  onDeleteExpenseCategory?: (categoryName: string, reassignTo?: string) => void;
  bankAccounts?: BankAccount[];
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  currentUser,
  onAddExpense,
  onDeleteExpense,
  onBatchUpdateExpenses,
  onOpenAuditLogs,
  allUsers = [],
  activeStoreId,
  onSaveExpenseCategories,
  onRenameExpenseCategory,
  onDeleteExpenseCategory,
  bankAccounts = [],
}) => {
  const { dir, t } = useI18n();
  const { formatMoney, symbol } = useCurrency();
  const emailLow = String(currentUser?.email || '').trim().toLowerCase();
  const isOwnerOrSuperAdmin =
    isShopOwnerRole(currentUser) ||
    emailLow === 'nivajuma@gmail.com' ||
    emailLow === 'rofanipos@gmail.com';
  const canAddExpense = isOwnerOrSuperAdmin || canAddDailyExpensePermission(currentUser);
  const canViewOwnExpenses = isOwnerOrSuperAdmin || canViewOwnExpensesPermission(currentUser);
  const canViewAllExpenses =
    isOwnerOrSuperAdmin || canViewAllExpensesPermission(currentUser);
  const canEditOrDeleteExpense =
    isOwnerOrSuperAdmin || canEditOrDeleteExpensesPermission(currentUser);

  const visibleExpenses = useMemo(() => {
    if (canViewAllExpenses) return expenses;
    if (canViewOwnExpenses) {
      return expenses.filter((e) => isExpenseRecordedByUser(e, currentUser));
    }
    return [];
  }, [expenses, canViewAllExpenses, canViewOwnExpenses, currentUser]);

  const [managedExpenseCategories, setManagedExpenseCategoriesLocal] = useExpenseCategories(activeStoreId);
  const allFilterCategories = useMemo(
    () => mergeWithObservedExpenseCategories(managedExpenseCategories, visibleExpenses),
    [managedExpenseCategories, visibleExpenses]
  );
  const [showCategoryManagerModal, setShowCategoryManagerModal] = useState(false);
  const [isAddingCategoryInline, setIsAddingCategoryInline] = useState(false);
  const [inlineNewCatName, setInlineNewCatName] = useState('');
  const [inlineCatError, setInlineCatError] = useState<string | null>(null);
  const [duplicateCatNotice, setDuplicateCatNotice] = useState<string | null>(null);
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [showModal, setShowModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_expenses_show_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_show_modal', showModal);
  }, [showModal]);

  const [filterCategory, setFilterCategory] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_expenses_cat_filter', 'All', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_cat_filter', filterCategory);
  }, [filterCategory]);

  const [filterRecurring, setFilterRecurring] = useState<'All' | 'Recurring' | 'One-Time'>(() =>
    safeGetJSON<'All' | 'Recurring' | 'One-Time'>('retail_pos_expenses_rec_filter', 'All', (val) =>
      ['All', 'Recurring', 'One-Time'].includes(val)
    )
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_rec_filter', filterRecurring);
  }, [filterRecurring]);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Auto Deduplicate Repeated Expenses Modal State
  const [showDeduplicateModal, setShowDeduplicateModal] = useState<boolean>(false);

  // Form state
  const [category, setCategory] = useState<Expense['category']>(() =>
    safeGetJSON<Expense['category']>('retail_pos_expenses_draft_cat', 'Utilities', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_cat', category);
  }, [category]);

  const [description, setDescription] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_expenses_draft_desc', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_desc', description);
  }, [description]);

  const [amount, setAmount] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_expenses_draft_amt', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_amt', amount);
  }, [amount]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    safeGetJSON<PaymentMethod>('retail_pos_expenses_draft_pm', 'cash', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_pm', paymentMethod);
  }, [paymentMethod]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');

  const [receiptNo, setReceiptNo] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_expenses_draft_receipt', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_receipt', receiptNo);
  }, [receiptNo]);

  const [recurringType, setRecurringType] = useState<RecurringFrequency>(() =>
    safeGetJSON<RecurringFrequency>('retail_pos_expenses_draft_rec', 'One-Time', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_expenses_draft_rec', recurringType);
  }, [recurringType]);

  const localTodayYmd = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const [expenseDate, setExpenseDate] = useState<string>(localTodayYmd);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');

  // Voice Expense Entry state (Web Speech API)
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  const stopVoiceRecognition = () => {
    try {
      speechRecognitionRef.current?.stop?.();
    } catch {}
    speechRecognitionRef.current = null;
    setIsListeningVoice(false);
  };

  useEffect(() => {
    if (!showModal) {
      stopVoiceRecognition();
    }
    return () => {
      stopVoiceRecognition();
    };
  }, [showModal]);

  const applySpokenExpenseTranscript = (transcript: string) => {
    const clean = transcript.trim();
    if (!clean) return;

    const amtMatch = clean.match(/(?:ksh|kes|shs?|usd|\$)?\s*(\d[\d,]*(?:\.\d+)?)/i);
    if (amtMatch?.[1]) {
      const numeric = amtMatch[1].replace(/,/g, '');
      if (Number(numeric) > 0) {
        setAmount(numeric);
      }
    }

    if (/\b(?:m-?pesa|mpesa|till|paybill)\b/i.test(clean)) {
      setPaymentMethod('mpesa');
    } else if (/\b(?:card|visa|mastercard|swipe)\b/i.test(clean)) {
      setPaymentMethod('credit_card');
    } else if (/\b(?:cheque|check|bank)\b/i.test(clean)) {
      setPaymentMethod('cheque');
    } else if (/\bupi\b/i.test(clean)) {
      setPaymentMethod('upi');
    } else if (/\bcash\b/i.test(clean)) {
      setPaymentMethod('cash');
    }

    const lower = clean.toLowerCase();
    const matchedExisting = allFilterCategories.find((cat) => lower.includes(cat.toLowerCase()));
    if (matchedExisting) {
      setCategory(matchedExisting);
    } else if (/\b(?:electricity|power|token|kplc|water|internet|wifi|fibre)\b/i.test(clean)) {
      const util = allFilterCategories.find((c) => /utilit/i.test(c)) || 'Utilities';
      setCategory(util);
    } else if (/\b(?:rent|lease)\b/i.test(clean)) {
      const rentCat = allFilterCategories.find((c) => /rent/i.test(c)) || 'Rent';
      setCategory(rentCat);
    } else if (/\b(?:salary|salaries|wage|wages|staff|worker|allowance)\b/i.test(clean)) {
      const salCat = allFilterCategories.find((c) => /salar|wage/i.test(c)) || 'Salaries';
      setCategory(salCat);
    } else if (/\b(?:transport|fuel|boda|rider|delivery|petrol|diesel|fare)\b/i.test(clean)) {
      const transCat = allFilterCategories.find((c) => /transport/i.test(c)) || 'Transport';
      setCategory(transCat);
    }

    const cleanedDesc = clean
      .replace(/^(?:log|add|record|new)\s+(?:an?\s+)?expense\s*(?:for|of)?\s*/i, '')
      .trim();
    setDescription(cleanedDesc.charAt(0).toUpperCase() + cleanedDesc.slice(1));
  };

  const handleToggleVoiceExpense = () => {
    setVoiceError(null);
    if (isListeningVoice) {
      stopVoiceRecognition();
      return;
    }

    const SpeechRecCtor =
      typeof window !== 'undefined' &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (!SpeechRecCtor) {
      setVoiceError(
        'Voice input is unavailable in this browser. Type your expense below or open in Chrome/Edge mobile.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListeningVoice(true);
        setVoiceTranscript('');
      };
      recognition.onresult = (event: any) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0]?.transcript || '');
        }
        const combined = parts.join(' ').trim();
        setVoiceTranscript(combined);
        const latest = event.results[event.results.length - 1];
        if (latest?.isFinal && combined) {
          applySpokenExpenseTranscript(combined);
        }
      };
      recognition.onerror = (event: any) => {
        if (event?.error === 'not-allowed') {
          setVoiceError('Microphone permission denied. Allow microphone access or enter expense manually.');
        } else if (event?.error !== 'aborted') {
          setVoiceError('Could not capture voice cleanly. Please try speaking again or type manually.');
        }
        setIsListeningVoice(false);
      };
      recognition.onend = () => {
        setIsListeningVoice(false);
        speechRecognitionRef.current = null;
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoiceError('Could not start microphone voice capture on this device.');
      setIsListeningVoice(false);
    }
  };

  const todayStr = localTodayYmd;

  // Duplicate expenses detection (owner/all-expenses access only)
  const duplicateExpenseGroups =
    canViewAllExpenses && canEditOrDeleteExpense ? detectDuplicateExpenses(visibleExpenses) : [];
  const totalDuplicateExpensesCount = duplicateExpenseGroups.reduce((acc, g) => acc + g.duplicateExpenses.length, 0);

  // Due recurring expenses detection (owner/all-expenses access only)
  const dueRecurringExpenses =
    canViewAllExpenses && canAddExpense
      ? visibleExpenses.filter(
          (e) => e.recurringType && e.recurringType !== 'One-Time' && e.nextDueDate && e.nextDueDate <= todayStr
        )
      : [];

  const handleConfirmDeduplicate = () => {
    if (!canViewAllExpenses || !canEditOrDeleteExpense) return;
    const result = deduplicateExpenses(expenses);
    if (onBatchUpdateExpenses) {
      onBatchUpdateExpenses(result.cleanedExpenses);
    } else {
      // Fallback: delete duplicate expense IDs one by one
      result.groups.forEach((g) => {
        g.duplicateExpenses.forEach((dup) => onDeleteExpense(dup.id));
      });
    }
    setShowDeduplicateModal(false);
    setActionToast(`✨ Auto-deleted ${result.removedExpensesCount} repeated expense records! Catalog cleaned.`);
  };

  const handleAutoProcessDueRecurring = () => {
    if (!canViewAllExpenses || !canAddExpense) return;
    const { newExpenses, processedCount } = processDueRecurringExpenses(visibleExpenses, currentUser.name);
    if (processedCount > 0 && onBatchUpdateExpenses) {
      onBatchUpdateExpenses(newExpenses);
      setActionToast(`✨ Auto-processed ${processedCount} due recurring expense cycles and updated schedule dates!`);
    } else {
      setActionToast(`No due recurring expenses were pending processing.`);
    }
  };

  const filteredExpenses = visibleExpenses.filter((e) => {
    const matchesCat = filterCategory === 'All' || e.category === filterCategory;
    const matchesRec =
      filterRecurring === 'All' ||
      (filterRecurring === 'Recurring' && e.recurringType && e.recurringType !== 'One-Time') ||
      (filterRecurring === 'One-Time' && (!e.recurringType || e.recurringType === 'One-Time'));
    return matchesCat && matchesRec;
  });

  const totalExpenseAmount = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Recurring stats
  const recurringExpensesList = visibleExpenses.filter((e) => e.recurringType && e.recurringType !== 'One-Time');
  const totalRecurringMonthlyEst = recurringExpensesList.reduce((sum, e) => {
    if (e.recurringType === 'Daily') return sum + e.amount * 30;
    if (e.recurringType === 'Monthly') return sum + e.amount;
    if (e.recurringType === 'Yearly') return sum + e.amount / 12;
    return sum;
  }, 0);

  // Expense breakdown by category
  const categoryTotals: Record<string, number> = visibleExpenses.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.amount;
    return acc;
  }, {} as Record<string, number>);

  const categoryEntries: [string, number][] = Object.entries(categoryTotals);
  const sortedCategories = categoryEntries.sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCategories.length > 0 ? sortedCategories[0] : null;

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(amount);
    const matchedWorker = category === 'Salaries' && selectedWorkerId
      ? allUsers.find((u) => u.id === selectedWorkerId)
      : undefined;
    const effectiveDesc = description.trim() || (matchedWorker ? `Daily Wage - ${matchedWorker.name}` : '');
    if (!effectiveDesc || isNaN(parsedAmt) || parsedAmt <= 0) return;

    const chosenDate = (expenseDate || todayStr).slice(0, 10);
    const isRec = recurringType !== 'One-Time';
    const nextDue = isRec ? computeNextDueDate(chosenDate, recurringType) : undefined;

    const linkedBank =
      (paymentMethod === 'cheque' || paymentMethod === 'bank_transfer') && selectedBankAccountId
        ? bankAccounts.find((b) => b.id === selectedBankAccountId)
        : undefined;

    const newExp: Expense = {
      id: category === 'Salaries' && matchedWorker ? `exp-wage-${Date.now()}` : `exp-${Date.now()}`,
      date: chosenDate,
      category,
      description: effectiveDesc,
      amount: parsedAmt,
      paymentMethod,
      ...(linkedBank ? { bankAccountId: linkedBank.id, bankAccountName: linkedBank.name } : {}),
      recordedBy: currentUser.name,
      recordedById: currentUser.id,
      createdById: currentUser.id,
      ...(currentUser.email ? { recordedByEmail: currentUser.email } : {}),
      receiptNo: receiptNo.trim() || `REC-${Math.floor(100 + Math.random() * 900)}`,
      recurringType,
      isRecurring: isRec,
      nextDueDate: nextDue,
      status: 'Paid',
      ...(matchedWorker ? { workerId: matchedWorker.id, workerName: matchedWorker.name, entryType: 'daily_wage' as const } : {}),
      ...(activeStoreId ? { storeId: activeStoreId } : {}),
    };

    onAddExpense(newExp);
    if (!canViewAllExpenses && !canViewOwnExpenses) {
      setActionToast(`Recorded expense "${effectiveDesc}" (${formatMoney(parsedAmt, { showDecimals: true })}).`);
    }
    setShowModal(false);
    setIsAddingCategoryInline(false);
    setInlineNewCatName('');
    setInlineCatError(null);
    setDuplicateCatNotice(null);
    setDescription('');
    setAmount('');
    setReceiptNo('');
    setSelectedBankAccountId('');
    setRecurringType('One-Time');
    setExpenseDate(todayStr);
    setSelectedWorkerId('');
  };

  const persistCategories = (nextCats: string[]) => {
    const saved = setManagedExpenseCategoriesLocal(nextCats);
    onSaveExpenseCategories?.(saved);
    return saved;
  };

  const handleAddExpenseCategory = (name: string) => {
    const cleaned = cleanExpenseCategoryName(name);
    if (!cleaned) return;
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all') return;
    const existing = allFilterCategories.find((c) => getExpenseCategoryComparisonKey(c) === compKey);
    if (existing) {
      setCategory(existing);
      setDuplicateCatNotice(`Category "${formatExpenseCategoryLabel(existing)}" already exists — selected existing category.`);
      return;
    }
    setDuplicateCatNotice(null);
    persistCategories([...managedExpenseCategories, cleaned]);
  };

  const handleRenameExpenseCategoryLocalOrRemote = (
    oldName: string,
    newName: string,
    updatePastRecords: boolean
  ) => {
    const cleaned = cleanExpenseCategoryName(newName);
    if (!cleaned) return;
    if (onRenameExpenseCategory) {
      onRenameExpenseCategory(oldName, cleaned, updatePastRecords);
    } else {
      const updatedList = managedExpenseCategories.map((c) =>
        getExpenseCategoryComparisonKey(c) === getExpenseCategoryComparisonKey(oldName) ? cleaned : c
      );
      persistCategories(updatedList);
      if (updatePastRecords && onBatchUpdateExpenses) {
        const nowIso = new Date().toISOString();
        onBatchUpdateExpenses(
          expenses.map((exp) =>
            exp.category === oldName ? { ...exp, category: cleaned, updatedAt: nowIso } : exp
          )
        );
      }
    }
    if (getExpenseCategoryComparisonKey(category) === getExpenseCategoryComparisonKey(oldName)) {
      setCategory(cleaned);
    }
    if (getExpenseCategoryComparisonKey(filterCategory) === getExpenseCategoryComparisonKey(oldName)) {
      setFilterCategory(cleaned);
    }
  };

  const handleDeleteExpenseCategoryLocalOrRemote = (categoryName: string, reassignTo?: string) => {
    if (onDeleteExpenseCategory) {
      onDeleteExpenseCategory(categoryName, reassignTo);
    } else {
      const nextList = managedExpenseCategories.filter(
        (c) => getExpenseCategoryComparisonKey(c) !== getExpenseCategoryComparisonKey(categoryName)
      );
      persistCategories(nextList);
      if (reassignTo && onBatchUpdateExpenses) {
        const nowIso = new Date().toISOString();
        onBatchUpdateExpenses(
          expenses.map((exp) =>
            exp.category === categoryName ? { ...exp, category: reassignTo, updatedAt: nowIso } : exp
          )
        );
      }
    }
    if (getExpenseCategoryComparisonKey(category) === getExpenseCategoryComparisonKey(categoryName)) {
      setCategory(reassignTo || managedExpenseCategories.find((c) => c !== categoryName) || 'Miscellaneous');
    }
    if (getExpenseCategoryComparisonKey(filterCategory) === getExpenseCategoryComparisonKey(categoryName)) {
      setFilterCategory('All');
    }
  };

  const handleRestoreDefaultCategories = () => {
    const existingKeys = new Set(
      managedExpenseCategories.map((c) => getExpenseCategoryComparisonKey(c))
    );
    const missing = DEFAULT_EXPENSE_CATEGORIES.filter(
      (def) => !existingKeys.has(getExpenseCategoryComparisonKey(def))
    );
    if (missing.length > 0) {
      persistCategories([...managedExpenseCategories, ...missing]);
    }
  };

  const handleInlineAddCategory = () => {
    setInlineCatError(null);
    setDuplicateCatNotice(null);
    const cleaned = cleanExpenseCategoryName(inlineNewCatName);
    if (!cleaned) {
      setInlineCatError('Enter a category name.');
      return;
    }
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all') {
      setInlineCatError('"All" cannot be used as a category name.');
      return;
    }
    const existing = allFilterCategories.find(
      (c) => getExpenseCategoryComparisonKey(c) === compKey
    );
    if (existing) {
      const displayExisting = formatExpenseCategoryLabel(existing);
      setCategory(existing);
      setInlineNewCatName('');
      setIsAddingCategoryInline(false);
      setDuplicateCatNotice(`Category "${displayExisting}" already exists — selected existing category.`);
      setActionToast(`Category "${displayExisting}" already exists — selected existing category.`);
      return;
    }
    persistCategories([...managedExpenseCategories, cleaned]);
    setCategory(cleaned);
    setInlineNewCatName('');
    setIsAddingCategoryInline(false);
    setActionToast(`Added & selected expense category "${cleaned}".`);
  };

  const handleProcessNextCycle = (exp: Expense) => {
    if (!canViewAllExpenses || !canAddExpense) return;
    if (!exp.recurringType || exp.recurringType === 'One-Time') return;
    const processDate = exp.nextDueDate || new Date().toISOString().slice(0, 10);
    const newNextDue = computeNextDueDate(processDate, exp.recurringType);

    const nextCycleExp: Expense = {
      id: `exp-${Date.now()}`,
      date: processDate,
      category: exp.category,
      description: `${exp.description} (${exp.recurringType} Renewal)`,
      amount: exp.amount,
      paymentMethod: exp.paymentMethod,
      recordedBy: currentUser.name,
      recordedById: currentUser.id,
      createdById: currentUser.id,
      ...(currentUser.email ? { recordedByEmail: currentUser.email } : {}),
      receiptNo: `RNW-${Math.floor(1000 + Math.random() * 9000)}`,
      recurringType: exp.recurringType,
      isRecurring: true,
      nextDueDate: newNextDue,
      status: 'Paid',
      ...(activeStoreId ? { storeId: activeStoreId } : {}),
    };

    onAddExpense(nextCycleExp);
  };

  const handleExportExpensesPdf = () => {
    if (!canViewAllExpenses) return;
    return runLockedAction('pdf', () => {
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 26, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('EXPENSE AUDIT REPORT', 14, 12);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Category: ${filterCategory} | Type: ${filterRecurring} | Generated: ${new Date().toLocaleString()}`,
        14,
        20
      );

      autoTable(doc, {
        startY: 32,
        head: [['Date', 'Category', 'Description', 'Payment', 'Receipt #', 'Schedule', 'Amount']],
        body: filteredExpenses.map((e) => [
          e.date,
          e.category,
          e.description,
          (e.paymentMethod || 'cash').toUpperCase(),
          e.receiptNo || '-',
          e.recurringType || 'One-Time',
          formatMoney(e.amount, { showDecimals: true }),
        ]),
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8, cellPadding: 2.5 },
      });

      const finalY = ((doc as any).lastAutoTable?.finalY || 40) + 8;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(
        `Total Expenses (${filteredExpenses.length} entries): ${formatMoney(totalExpenseAmount, { showDecimals: true })}`,
        14,
        finalY
      );
      doc.save(`Expenses_Report_${todayStr}.pdf`);
      setActionToast(`Expense PDF downloaded (${filteredExpenses.length} entries).`);
    });
  };

  const handleExportExpensesCsv = () => {
    if (!canViewAllExpenses) return;
    return runLockedAction('excel', () => {
      const headers = ['Date', 'Category', 'Description', 'Amount', 'Payment Method', 'Receipt No', 'Schedule', 'Recorded By'];
      const rows = filteredExpenses.map((e) => [
        e.date,
        e.category,
        e.description,
        Number(e.amount || 0).toFixed(2),
        e.paymentMethod || 'cash',
        e.receiptNo || '',
        e.recurringType || 'One-Time',
        e.recordedBy || '',
      ]);
      const csv = [headers, ...rows]
        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      downloadBlobFile(csv, `Expenses_${todayStr}.csv`);
      setActionToast(`Expense Excel/CSV downloaded (${filteredExpenses.length} rows).`);
    });
  };

  const handleShareExpenses = () => {
    if (!canViewAllExpenses) return;
    return runLockedAction('share', async () => {
      const topLines = categoryEntries
        .slice(0, 5)
        .map(([cat, total]) => `• ${cat}: ${formatMoney(total, { showDecimals: true })}`)
        .join('\n');
      const text = `*Expense Summary (${filterCategory} / ${filterRecurring})*\nEntries: ${filteredExpenses.length}\nTotal Expenses: ${formatMoney(totalExpenseAmount, { showDecimals: true })}\nEst. Monthly Recurring: ${formatMoney(totalRecurringMonthlyEst, { showDecimals: true })}${topLines ? `\n\n*By Category:*\n${topLines}` : ''}`;
      await triggerNativeOrWhatsAppShare({ title: 'Expense Summary', text });
    });
  };

  return (
    <div dir={dir} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-slate-100">{t('expenses.heading')}</h2>
            <p className="text-xs text-slate-400">
              {canViewAllExpenses
                ? t('expenses.subtitle')
                : canViewOwnExpenses
                ? 'Showing only expenses recorded by you'
                : 'Record your daily shop expenses'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canViewAllExpenses && canEditOrDeleteExpense && (
            <button
              id="btn-auto-delete-duplicate-expenses"
              onClick={() => setShowDeduplicateModal(true)}
              className="bg-amber-950/80 hover:bg-amber-900 border border-amber-600/80 text-amber-200 font-extrabold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg relative cursor-pointer"
              title="Scan expense logs for duplicate/repeated records and auto-delete redundant entries"
            >
              <Trash2 className="w-4 h-4 text-amber-400" />
              <span>Auto Delete Repeated</span>
              {duplicateExpenseGroups.length > 0 && (
                <span className="bg-amber-500 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full font-mono">
                  {duplicateExpenseGroups.length}
                </span>
              )}
            </button>
          )}

          {canViewAllExpenses && canAddExpense && dueRecurringExpenses.length > 0 && (
            <button
              id="btn-auto-process-due-recurring"
              onClick={handleAutoProcessDueRecurring}
              className="bg-indigo-950 hover:bg-indigo-900 border border-indigo-600/80 text-indigo-200 font-extrabold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg relative cursor-pointer"
              title="Auto process due recurring expenses for the current cycle"
            >
              <RefreshCw className="w-4 h-4 text-indigo-400 animate-spin" />
              <span>Auto Process Due ({dueRecurringExpenses.length})</span>
            </button>
          )}

          {canViewAllExpenses && canAddExpense && (
            <button
              type="button"
              onClick={() => {
                setCategory('Salaries');
                setRecurringType('One-Time');
                setExpenseDate(todayStr);
                if (allUsers.length > 0 && !selectedWorkerId) {
                  setSelectedWorkerId(allUsers[0].id);
                  if (!description.trim()) {
                    setDescription(`Daily Wage - ${allUsers[0].name}`);
                  }
                }
                setShowModal(true);
              }}
              className="bg-emerald-700 hover:bg-emerald-600 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Log Daily Wage
            </button>
          )}

          {canAddExpense && (canViewAllExpenses || canViewOwnExpenses) && (
            <button
              id="btn-add-expense"
              onClick={() => {
                setExpenseDate(todayStr);
                setShowModal(true);
              }}
              className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-sky-600/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {t('expenses.addExpense')}
            </button>
          )}

          {canViewAllExpenses && onOpenAuditLogs && (
            <button
              type="button"
              onClick={onOpenAuditLogs}
              className="bg-purple-950/80 hover:bg-purple-900 border border-purple-700/80 text-purple-300 font-bold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg cursor-pointer"
              title="View Role Authorization Audit Ledger"
            >
              <ShieldAlert className="w-4 h-4 text-purple-400" />
              <span>Audit Trail</span>
            </button>
          )}

          {canViewAllExpenses && (
            <button
              type="button"
              id="btn-manage-expense-categories"
              onClick={() => setShowCategoryManagerModal(true)}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Add, edit, or delete expense categories"
            >
              <Tag className="w-4 h-4 text-sky-400" />
              <span>Manage Categories</span>
            </button>
          )}

          {canViewAllExpenses && (
            <HeaderDownloadButton
              onClick={() => setIsDownloadModalOpen(true)}
              isBusy={isExportBusy}
            />
          )}
        </div>
      </div>

      {/* Action Toast Notification */}
      {actionToast && (
        <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border border-emerald-500/80 p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-emerald-300 font-extrabold text-xs animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{actionToast}</span>
          </div>
          <button onClick={() => setActionToast(null)} className="p-1 text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Alert Banner: Due Recurring Overheads (owner/all-expenses access only) */}
      {canViewAllExpenses && dueRecurringExpenses.length > 0 && (
        <div className="bg-gradient-to-r from-indigo-950/90 via-slate-900 to-indigo-950/90 border border-indigo-500/80 p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-indigo-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 text-indigo-400 rounded-xl border border-indigo-500/40 shrink-0">
              <Clock className="w-5 h-5 animate-pulse text-indigo-400" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-indigo-100 flex items-center gap-2">
                <span>Due Recurring Overheads Pending Processing</span>
                <span className="bg-indigo-500 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {dueRecurringExpenses.length} pending
                </span>
              </h4>
              <p className="text-xs text-indigo-300/80 mt-0.5">
                Recurring schedules (e.g. Rent, Utilities, Transport, Fibre) are due for renewal. Process them in 1-click!
              </p>
            </div>
          </div>

          <button
            onClick={handleAutoProcessDueRecurring}
            className="bg-indigo-500 hover:bg-indigo-400 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-indigo-500/20 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-slate-950" />
            <span>Auto Process Due Overheads ({dueRecurringExpenses.length})</span>
          </button>
        </div>
      )}

      {/* Alert Banner: Duplicate / Repeated Expense Records (owner/all-expenses access only) */}
      {canViewAllExpenses && duplicateExpenseGroups.length > 0 && (
        <div className="bg-gradient-to-r from-amber-950/90 via-slate-900 to-amber-950/90 border border-amber-500/80 p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-200">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/40 shrink-0">
              <AlertTriangle className="w-5 h-5 animate-pulse text-amber-400" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-amber-100 flex items-center gap-2">
                <span>Repeated / Duplicate Expense Records Detected</span>
                <span className="bg-amber-500 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {duplicateExpenseGroups.length} {duplicateExpenseGroups.length === 1 ? 'group' : 'groups'} ({totalDuplicateExpensesCount} repeated logs)
                </span>
              </h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Found duplicate expense entries with matching receipt numbers or identical date, category, and amount.
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowDeduplicateModal(true)}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-amber-500/20 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-slate-950" />
            <span>Auto Delete Repeated Expenses ({totalDuplicateExpensesCount})</span>
          </button>
        </div>
      )}

      {/* Summary Stat Cards (store-wide totals hidden unless View All Store Expenses is ON) */}
      {canViewAllExpenses && (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setFilterCategory('All');
            setFilterRecurring('All');
            document.getElementById('expense-audit-records-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl space-y-1 text-left transition active:scale-[0.99] cursor-pointer ${
            filterCategory === 'All' && filterRecurring === 'All'
              ? 'border-rose-500/60 ring-1 ring-rose-500/30'
              : 'border-slate-800 hover:border-rose-500/40'
          }`}
        >
          <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
            <span>Total Recorded Expenses</span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400">
              <span>View</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-rose-400 font-mono tabular-nums">
            {formatMoney(totalExpenseAmount, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-500">{filteredExpenses.length} transaction entries</div>
        </button>

        {/* Recurring Overheads Est */}
        <button
          type="button"
          onClick={() => {
            setFilterRecurring((prev) => (prev === 'Recurring' ? 'All' : 'Recurring'));
            document.getElementById('expense-audit-records-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl space-y-1 text-left transition active:scale-[0.99] cursor-pointer ${
            filterRecurring === 'Recurring'
              ? 'border-indigo-500/60 ring-1 ring-indigo-500/30'
              : 'border-slate-800 hover:border-indigo-500/40'
          }`}
        >
          <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Repeat className="w-3.5 h-3.5 text-indigo-400" />
              <span>Est. Monthly Recurring</span>
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-400">
              <span>View</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="text-2xl font-extrabold text-indigo-400 font-mono tabular-nums">
            {formatMoney(totalRecurringMonthlyEst, { showDecimals: true })}
          </div>
          <div className="text-[11px] text-slate-400">{recurringExpensesList.length} active recurring schedules</div>
        </button>

        {/* Highest Category */}
        <button
          type="button"
          onClick={() => {
            if (topCategory) {
              setFilterCategory((prev) => (prev === topCategory[0] ? 'All' : topCategory[0]));
            }
            document.getElementById('expense-audit-records-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className={`bg-slate-900 hover:bg-slate-800/80 border p-4 rounded-2xl space-y-1 text-left transition active:scale-[0.99] cursor-pointer ${
            topCategory && filterCategory === topCategory[0]
              ? 'border-amber-500/60 ring-1 ring-amber-500/30'
              : 'border-slate-800 hover:border-amber-500/40'
          }`}
        >
          <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
            <span>Top Expense Category</span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400">
              <span>View</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="text-lg font-bold text-slate-100 truncate">
            {topCategory ? topCategory[0] : 'None'}
          </div>
          <div className="text-xs font-mono text-amber-400 tabular-nums">
            {topCategory ? formatMoney(topCategory[1], { showDecimals: true }) : formatMoney(0, { showDecimals: true })}
          </div>
        </button>

        {/* Category Breakdown list */}
        <div className="bg-slate-900 border border-slate-800 p-3 rounded-2xl flex items-center overflow-x-auto">
          <div className="space-y-1 text-xs w-full">
            <div className="text-slate-400 font-semibold mb-1 flex items-center justify-between">
              <span>Categories Breakdown</span>
              <span className="text-[10px] text-sky-400 font-bold">Tap to filter</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              {categoryEntries.slice(0, 4).map(([cat, total]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setFilterCategory((prev) => (prev === cat ? 'All' : cat));
                    document.getElementById('expense-audit-records-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`flex justify-between items-center px-1.5 py-1 rounded-lg border text-left transition cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-sky-600/20 border-sky-400 text-sky-200'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="font-mono ml-1 shrink-0">{formatMoney(total)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Monthly Expense Breakdown Chart (hidden unless View All Store Expenses is ON) */}
      {canViewAllExpenses && (
        <MonthlyExpenseCategoryChart
          expenses={visibleExpenses}
          activeCategoryFilter={filterCategory}
          onCategoryFilterChange={setFilterCategory}
          activeStoreId={activeStoreId}
        />
      )}

      {/* Expense Logs Table (or inline Record Expense form when View Own & View All are both OFF) */}
      {!canViewAllExpenses && !canViewOwnExpenses ? (
        canAddExpense ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl max-w-xl mx-auto">
            <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-800">
              <div>
                <h3 className="font-bold text-sm text-slate-100">Record Daily Expense</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Submit a new expense entry for this shift. Expense history is restricted for your role.
                </p>
              </div>
              <button
                type="button"
                id="btn-add-expense"
                onClick={() => {
                  setExpenseDate(todayStr);
                  setShowModal(true);
                }}
                className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Full Form
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Expense Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    {allFilterCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatExpenseCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description / Particulars *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Electricity tokens or rider fare"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Amount ({symbol}) *</label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    placeholder="0"
                    value={amount === '0' || amount === '' ? '' : amount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono tabular-nums focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="cash">Cash</option>
                    <option value="mpesa">M-Pesa</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="upi">UPI</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Receipt / Voucher No. (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. REC-9921"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="w-full sm:w-auto bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Record Expense</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400 text-xs">
            Expense viewing and entry are disabled for your account. Ask the store owner to update your permissions.
          </div>
        )
      ) : (
      <div id="expense-audit-records-table" className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl scroll-mt-6">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-950/40">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-bold text-sm text-slate-200">
                {canViewAllExpenses ? 'Expense Audit Records' : 'My Recorded Expenses'}
              </h3>
              {(filterCategory !== 'All' || filterRecurring !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCategory('All');
                    setFilterRecurring('All');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/50 text-sky-300 cursor-pointer transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Show All</span>
                </button>
              )}
              {filterCategory !== 'All' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-950/90 border border-sky-500/60 text-sky-300 animate-fadeIn">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: getExpenseCategoryStyle(filterCategory).fill }}
                  />
                  <span>Category: {formatExpenseCategoryLabel(filterCategory)}</span>
                  <button
                    type="button"
                    onClick={() => setFilterCategory('All')}
                    className="text-sky-400 hover:text-white p-0.5 rounded hover:bg-sky-900/60 transition cursor-pointer"
                    title="Clear category filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {canViewAllExpenses
                ? filterCategory !== 'All'
                  ? `Showing ${filteredExpenses.length} ${filteredExpenses.length === 1 ? 'item' : 'items'} in "${filterCategory}" (Total: ${formatMoney(totalExpenseAmount, { showDecimals: true })})`
                  : 'Track standard operating costs & recurring scheduled expenses'
                : 'Showing only expenses recorded by you'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setFilterRecurring('All')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  filterRecurring === 'All' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilterRecurring('Recurring')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 ${
                  filterRecurring === 'Recurring' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Repeat className="w-3 h-3" /> Recurring
              </button>
              <button
                onClick={() => setFilterRecurring('One-Time')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  filterRecurring === 'One-Time' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                One-Time
              </button>
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-1.5 rounded-xl focus:outline-none cursor-pointer"
            >
              <option value="All">All Categories</option>
              {allFilterCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {formatExpenseCategoryLabel(cat)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3.5">Date & Receipt #</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Frequency / Cycle</th>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Payment Method</th>
                <th className="p-3.5">Recorded By</th>
                <th className="p-3.5 text-right">Amount ({symbol})</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    <div className="space-y-2">
                      <p>
                        {!canViewAllExpenses && !canViewOwnExpenses
                          ? 'Your account can add daily expenses, but viewing expense history is disabled.'
                          : !canViewAllExpenses
                          ? `No expenses recorded by you yet${filterCategory !== 'All' ? ` for category "${filterCategory}"` : ''}.`
                          : `No expense records found${filterCategory !== 'All' ? ` for category "${filterCategory}"` : ''}.`}
                      </p>
                      {filterCategory !== 'All' && (
                        <button
                          type="button"
                          onClick={() => setFilterCategory('All')}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-400 hover:text-sky-300 rounded-xl text-xs font-bold transition cursor-pointer"
                        >
                          Show All Categories
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-800/50 transition">
                    <td className="p-3.5 font-mono">
                      <div className="text-slate-200 font-semibold">{exp.date}</div>
                      <div className="text-[10px] text-slate-500">{exp.receiptNo || 'N/A'}</div>
                    </td>

                    <td className="p-3.5">
                      {(() => {
                        const catStyle = getExpenseCategoryStyle(exp.category);
                        return (
                          <span
                            className={`inline-flex items-center gap-1.5 border font-medium px-2.5 py-1 rounded-lg text-[11px] ${catStyle.badgeBg} ${catStyle.badgeText} ${catStyle.borderColor}`}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: catStyle.fill }}
                            />
                            <span>{formatExpenseCategoryLabel(exp.category)}</span>
                          </span>
                        );
                      })()}
                    </td>

                    <td className="p-3.5">
                      {exp.recurringType && exp.recurringType !== 'One-Time' ? (
                        <div className="space-y-0.5">
                          <span className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-full text-[10px] border ${
                            exp.recurringType === 'Daily' ? 'bg-amber-950/80 border-amber-800 text-amber-400' :
                            exp.recurringType === 'Monthly' ? 'bg-indigo-950/80 border-indigo-800 text-indigo-400' :
                            'bg-purple-950/80 border-purple-800 text-purple-400'
                          }`}>
                            <Repeat className="w-2.5 h-2.5" />
                            {exp.recurringType}
                          </span>
                          {exp.nextDueDate && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              Next Due: <span className="text-slate-200">{exp.nextDueDate}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500 font-mono text-[11px]">One-Time</span>
                      )}
                    </td>

                    <td className="p-3.5 font-medium text-slate-200">{exp.description}</td>

                    <td className="p-3.5 uppercase text-[11px] font-mono text-slate-400">
                      {exp.paymentMethod}
                    </td>

                    <td className="p-3.5 text-slate-400">{exp.recordedBy}</td>

                    <td className="p-3.5 text-right font-mono font-bold text-rose-400 text-sm">
                      {formatMoney(exp.amount, { showDecimals: true })}
                    </td>

                    <td className="p-3.5 text-right flex items-center justify-end gap-1.5">
                      {canViewAllExpenses && canAddExpense && exp.recurringType && exp.recurringType !== 'One-Time' && (
                        <button
                          onClick={() => handleProcessNextCycle(exp)}
                          className="px-2.5 py-1 bg-indigo-950 hover:bg-indigo-900 border border-indigo-800 text-indigo-300 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                          title={`Process next ${exp.recurringType} cycle`}
                        >
                          <RefreshCw className="w-3 h-3 text-indigo-400" />
                          <span>Renew</span>
                        </button>
                      )}
                      {canEditOrDeleteExpense && (canViewAllExpenses || isExpenseRecordedByUser(exp, currentUser)) && (
                        <button
                          onClick={() => onDeleteExpense(exp.id)}
                          className="p-1.5 hover:bg-slate-800 text-slate-500 hover:text-rose-400 rounded-lg transition cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* MODAL: LOG EXPENSE */}
      {showModal && (
        <div
          className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-2xl w-full max-w-md h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] shadow-2xl flex flex-col overflow-hidden text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md flex justify-between items-center border-b border-slate-800 px-4 sm:px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold cursor-pointer"
                >
                  ← Back
                </button>
                <h3 className="font-bold text-sm text-slate-200">Log Store Expense</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close"
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pt-4 pb-32 sm:pb-6 space-y-4">

            {/* Voice Expense Entry Bar */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Voice Expense Entry</span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate">
                    Say e.g. &quot;Electricity tokens 1500 M-Pesa&quot;
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-voice-expense-mic"
                  onClick={handleToggleVoiceExpense}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                    isListeningVoice
                      ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse shadow-lg shadow-rose-900/40'
                      : 'bg-sky-600 hover:bg-sky-500 text-white shadow-sm'
                  }`}
                >
                  {isListeningVoice ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Listening...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>Speak</span>
                    </>
                  )}
                </button>
              </div>
              {voiceTranscript && (
                <div className="text-[11px] font-mono bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-emerald-300 flex items-center justify-between gap-2">
                  <span className="truncate">&ldquo;{voiceTranscript}&rdquo;</span>
                  <button
                    type="button"
                    onClick={() => applySpokenExpenseTranscript(voiceTranscript)}
                    className="text-[10px] font-sans font-bold text-sky-400 hover:text-sky-300 shrink-0 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}
              {voiceError && (
                <div className="text-[11px] text-amber-300 bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-1.5">
                  {voiceError}
                </div>
              )}
            </div>

            <form id="log-store-expense-form" onSubmit={handleCreateExpense} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Expense Date (Backdate OK) *</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-slate-400">Expense Category *</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingCategoryInline((v) => !v);
                          setInlineCatError(null);
                        }}
                        className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-700/60 px-2 py-0.5 rounded-lg inline-flex items-center gap-0.5 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New</span>
                      </button>
                      {canViewAllExpenses && (
                        <button
                          type="button"
                          onClick={() => setShowCategoryManagerModal(true)}
                          className="text-[11px] font-bold text-sky-400 hover:text-sky-300 bg-sky-950/60 hover:bg-sky-900/70 border border-sky-700/60 px-2 py-0.5 rounded-lg inline-flex items-center gap-0.5 transition cursor-pointer"
                          title="Edit or remove expense categories"
                        >
                          <Settings2 className="w-3 h-3" />
                          <span>Manage</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <select
                    value={category}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDuplicateCatNotice(null);
                      if (val === '__add_new__') {
                        setIsAddingCategoryInline(true);
                        setInlineCatError(null);
                      } else {
                        setCategory(val);
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    {allFilterCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatExpenseCategoryLabel(cat)}
                      </option>
                    ))}
                    <option value="__add_new__">+ Add New Category...</option>
                  </select>
                  {duplicateCatNotice && (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-300 bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-1.5">
                      {duplicateCatNotice}
                    </p>
                  )}
                </div>
              </div>

              {isAddingCategoryInline && (
                <div className="bg-slate-950/90 border border-emerald-600/40 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-300">
                      New Expense Category
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingCategoryInline(false);
                        setInlineCatError(null);
                      }}
                      className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={64}
                      autoFocus
                      value={inlineNewCatName}
                      onChange={(e) => {
                        setInlineNewCatName(e.target.value);
                        if (inlineCatError) setInlineCatError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleInlineAddCategory();
                        }
                      }}
                      placeholder="e.g. Packaging, Security, Internet..."
                      className="flex-1 bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-lg px-3 py-1.5 text-slate-100 text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleInlineAddCategory}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs shrink-0 transition cursor-pointer"
                    >
                      Save &amp; Select
                    </button>
                  </div>
                  {inlineCatError && (
                    <p className="text-[11px] text-rose-400 font-semibold">{inlineCatError}</p>
                  )}
                </div>
              )}

              {canViewAllExpenses && category === 'Salaries' && allUsers.length > 0 && (
                <div>
                  <label className="block text-slate-400 mb-1">Worker / Attendant (Links to Wages Report)</label>
                  <select
                    value={selectedWorkerId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedWorkerId(nextId);
                      const w = allUsers.find((u) => u.id === nextId);
                      if (w && (!description.trim() || description.startsWith('Daily Wage - '))) {
                        setDescription(`Daily Wage - ${w.name}`);
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                  >
                    <option value="">General / Specify in Description</option>
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-400 mb-1">Recurring Schedule / Frequency *</label>
                <select
                  value={recurringType}
                  onChange={(e) => setRecurringType(e.target.value as RecurringFrequency)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                >
                  <option value="One-Time">One-Time Expense (Standard)</option>
                  <option value="Daily">Daily Recurring (e.g. Daily Transport Float / Rider Allowance)</option>
                  <option value="Monthly">Monthly Recurring (e.g. Rent, Power, Salaries, Fibre)</option>
                  <option value="Yearly">Yearly Recurring (e.g. Business Permit, License, ETR Maintenance)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description / Particulars *</label>
                <input
                  type="text"
                  required
                  placeholder={category === 'Salaries' ? 'e.g. Daily Wage - Mary Wanjiku' : 'e.g. July shop electricity & water bill'}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Amount ({symbol}) *</label>
                <input
                  type="number"
                  step="1"
                  required
                  placeholder="0"
                  value={amount === '0' || amount === '' ? '' : amount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    const nextPm = e.target.value as PaymentMethod;
                    setPaymentMethod(nextPm);
                    if (
                      (nextPm === 'cheque' || nextPm === 'bank_transfer') &&
                      !selectedBankAccountId &&
                      bankAccounts.length > 0
                    ) {
                      setSelectedBankAccountId(bankAccounts[0].id);
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none capitalize"
                >
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="upi">UPI</option>
                </select>
              </div>

              {(paymentMethod === 'cheque' || paymentMethod === 'bank_transfer') &&
                bankAccounts.length > 0 && (
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Bank Account (Optional)
                    </label>
                    <select
                      value={selectedBankAccountId}
                      onChange={(e) => setSelectedBankAccountId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                    >
                      <option value="">-- Select Bank Account --</option>
                      {bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.accountNumber ? ` (${b.accountNumber})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div>
                <label className="block text-slate-400 mb-1">Receipt / Voucher Number</label>
                <input
                  type="text"
                  placeholder="e.g. REC-9921 (Optional)"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none"
                />
              </div>

            </form>
            </div>

            <div className="sticky bottom-0 z-20 shrink-0 bg-slate-950/95 backdrop-blur-md px-4 sm:px-5 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-slate-800 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold px-4 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="log-store-expense-form"
                className="flex-1 sm:flex-none bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
              >
                Save Expense
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AUTO DELETE REPEATED EXPENSES (owner/all-expenses access only) */}
      {canViewAllExpenses && canEditOrDeleteExpense && showDeduplicateModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/90 backdrop-blur-md flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            {/* Header */}
            <div className="sticky top-0 z-20 shrink-0 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/95 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                  <Trash2 className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    Auto-Delete Repeated Expenses
                  </h3>
                  <p className="text-xs text-slate-400">
                    Identifies and cleans duplicate expense entries logged on the same cycle or with identical receipt numbers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeduplicateModal(false)}
                className="p-2 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 pb-32 sm:pb-6 overflow-y-auto space-y-4 flex-1 min-h-0">
              {duplicateExpenseGroups.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                    <Sparkles className="w-8 h-8" />
                  </div>
                  <h4 className="text-lg font-bold text-white">No Duplicate Expense Records!</h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    All expense records in your audit log are unique. No repeated receipts or duplicate entries found.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-amber-950/40 border border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200">
                    <div>
                      <span className="font-extrabold text-amber-300 text-sm block">Expense Deduplication Summary</span>
                      <span>
                        Found <strong className="text-white">{duplicateExpenseGroups.length} duplicate groups</strong> containing{' '}
                        <strong className="text-amber-300">{totalDuplicateExpensesCount} repeated logs</strong>.
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Detected Duplicate Expense Clusters ({duplicateExpenseGroups.length})
                    </h5>

                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {duplicateExpenseGroups.map((group) => (
                        <div key={group.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-xs border-b border-slate-800/80 pb-2">
                            <span className="font-bold text-white flex items-center gap-2">
                              <span>{group.primaryExpense.description}</span>
                              <span className="text-[10px] font-mono bg-slate-800 px-2 py-0.5 rounded text-sky-300">
                                {group.matchReason}
                              </span>
                            </span>
                            <span className="text-amber-400 font-extrabold font-mono text-[11px]">
                              {formatMoney(group.primaryExpense.amount, { showDecimals: true })}
                            </span>
                          </div>

                          {/* Primary Kept */}
                          <div className="flex items-center justify-between bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-2.5 text-xs text-emerald-200">
                            <div className="flex items-center gap-2">
                              <span className="bg-emerald-500/20 text-emerald-400 font-extrabold text-[10px] px-2 py-0.5 rounded">
                                KEEP (Original)
                              </span>
                              <span className="font-semibold">{group.primaryExpense.date}</span>
                              <span className="text-[10px] text-slate-400 font-mono">({group.primaryExpense.receiptNo || 'N/A'})</span>
                            </div>
                            <span className="font-bold font-mono text-emerald-400">
                              {formatMoney(group.primaryExpense.amount)}
                            </span>
                          </div>

                          {/* Repeated Duplicates to Delete */}
                          <div className="space-y-1.5 pl-3 border-l-2 border-amber-500/40">
                            {group.duplicateExpenses.map((dup) => (
                              <div key={dup.id} className="flex items-center justify-between bg-rose-950/20 border border-rose-900/40 rounded-xl p-2 text-xs text-rose-300">
                                <div className="flex items-center gap-2">
                                  <span className="bg-rose-500/20 text-rose-400 font-bold text-[10px] px-2 py-0.5 rounded">
                                    DELETE (Repeated)
                                  </span>
                                  <span>{dup.date}</span>
                                  <span className="text-[10px] text-slate-400 font-mono">({dup.receiptNo || 'N/A'})</span>
                                </div>
                                <span className="font-bold font-mono text-rose-400">
                                  {formatMoney(dup.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeduplicateModal(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-4 py-2.5 rounded-xl text-xs transition"
              >
                Close
              </button>

              {duplicateExpenseGroups.length > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmDeduplicate}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-5 py-2.5 rounded-xl text-xs transition shadow-lg shadow-amber-500/20 flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-slate-950" />
                  <span>Confirm & Auto-Delete Repeated Expenses ({totalDuplicateExpensesCount})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {canViewAllExpenses && (
        <ExpenseCategoryManagerModal
          isOpen={showCategoryManagerModal}
          onClose={() => setShowCategoryManagerModal(false)}
          categories={managedExpenseCategories}
          expenses={visibleExpenses}
          onAddCategory={handleAddExpenseCategory}
          onRenameCategory={handleRenameExpenseCategoryLocalOrRemote}
          onDeleteCategory={handleDeleteExpenseCategoryLocalOrRemote}
          onRestoreDefaults={handleRestoreDefaultCategories}
          onSelectCategory={(catName) => setCategory(catName)}
        />
      )}

      {canViewAllExpenses && (
        <DownloadAsModal
          isOpen={isDownloadModalOpen}
          onClose={() => setIsDownloadModalOpen(false)}
          subtitle={`Expenses • ${filterCategory} (${filteredExpenses.length} entries)`}
          activeAction={exportAction}
          isBusy={isExportBusy}
          onExportExcel={handleExportExpensesCsv}
          onExportPdf={handleExportExpensesPdf}
          onShare={handleShareExpenses}
        />
      )}
    </div>
  );
};
