import React, { useState, useMemo } from 'react';
import {
  X,
  Tag,
  Plus,
  Edit2,
  Trash2,
  Check,
  Search,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { Expense } from '../../types';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  cleanExpenseCategoryName,
  formatExpenseCategoryLabel,
  getExpenseCategoryComparisonKey,
  getExpenseCategoryStyle,
  isDefaultExpenseCategory,
  mergeWithObservedExpenseCategories,
} from '../../utils/expenseCategories';

interface ExpenseCategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
  expenses: Expense[];
  onAddCategory: (name: string) => void;
  onRenameCategory: (oldName: string, newName: string, updatePastRecords: boolean) => void;
  onDeleteCategory: (categoryName: string, reassignTo?: string) => void;
  onRestoreDefaults?: () => void;
  onSelectCategory?: (categoryName: string) => void;
}

export const ExpenseCategoryManagerModal: React.FC<ExpenseCategoryManagerModalProps> = ({
  isOpen,
  onClose,
  categories,
  expenses,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onRestoreDefaults,
  onSelectCategory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Edit / Rename inline state
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editCatInput, setEditCatInput] = useState('');
  const [updatePastExpenses, setUpdatePastExpenses] = useState(true);

  // Delete confirmation state
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>('Miscellaneous');

  // Toast with optional Undo action for removed custom categories
  const [toast, setToast] = useState<{
    text: string;
    type: 'success' | 'error';
    undoCategoryName?: string;
  } | null>(null);

  const showNotice = (
    text: string,
    type: 'success' | 'error' = 'success',
    undoCategoryName?: string
  ) => {
    setToast({ text, type, undoCategoryName });
  };

  // Count how many past expenses use each category
  const usageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    (expenses || []).forEach((exp) => {
      const cat = cleanExpenseCategoryName(exp?.category || '');
      if (!cat) return;
      const key = getExpenseCategoryComparisonKey(cat);
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [expenses]);

  const getUsageCount = (cat: string) =>
    usageCounts[getExpenseCategoryComparisonKey(cat)] || 0;

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => {
      const display = formatExpenseCategoryLabel(c).toLowerCase();
      return c.toLowerCase().includes(q) || display.includes(q);
    });
  }, [categories, searchQuery]);

  const missingDefaultsCount = useMemo(() => {
    const activeKeys = new Set(categories.map((c) => getExpenseCategoryComparisonKey(c)));
    return DEFAULT_EXPENSE_CATEGORIES.filter(
      (def) => !activeKeys.has(getExpenseCategoryComparisonKey(def))
    ).length;
  }, [categories]);

  const knownCategories = useMemo(
    () => mergeWithObservedExpenseCategories(categories, expenses),
    [categories, expenses]
  );

  if (!isOpen) return null;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleaned = cleanExpenseCategoryName(newCategoryName);
    if (!cleaned) {
      setFormError('Please enter a category name.');
      return;
    }
    const compKey = getExpenseCategoryComparisonKey(cleaned);
    if (compKey === 'all') {
      setFormError('"All" is a reserved filter name.');
      return;
    }
    const duplicate = knownCategories.find(
      (c) => getExpenseCategoryComparisonKey(c) === compKey
    );
    if (duplicate) {
      const displayDuplicate = formatExpenseCategoryLabel(duplicate);
      onSelectCategory?.(duplicate);
      setNewCategoryName('');
      setFormError(`Category "${displayDuplicate}" already exists — selected existing category.`);
      showNotice(`Category "${displayDuplicate}" already exists — selected existing category.`, 'error');
      return;
    }

    onAddCategory(cleaned);
    onSelectCategory?.(cleaned);
    setNewCategoryName('');
    showNotice(`Added expense category "${cleaned}".`, 'success');
  };

  const handleStartEdit = (cat: string) => {
    setEditingCat(cat);
    setEditCatInput(cat === 'Salaries' ? 'Salaries & Wages' : cat);
    setUpdatePastExpenses(true);
    setConfirmDeleteCat(null);
    setFormError(null);
  };

  const handleSaveRename = (oldName: string) => {
    const cleaned = cleanExpenseCategoryName(editCatInput);
    if (!cleaned) {
      setFormError('Category name cannot be empty.');
      return;
    }
    const newCompKey = getExpenseCategoryComparisonKey(cleaned);
    if (newCompKey === 'all') {
      setFormError('"All" is a reserved filter name.');
      return;
    }

    const oldDisplay = formatExpenseCategoryLabel(oldName);
    if (cleaned.toLowerCase() === oldName.toLowerCase() || cleaned.toLowerCase() === oldDisplay.toLowerCase()) {
      setEditingCat(null);
      return;
    }

    const conflict = knownCategories.find(
      (c) =>
        getExpenseCategoryComparisonKey(c) === newCompKey &&
        getExpenseCategoryComparisonKey(c) !== getExpenseCategoryComparisonKey(oldName)
    );
    if (conflict) {
      setFormError(`Category "${formatExpenseCategoryLabel(conflict)}" already exists.`);
      return;
    }

    const count = getUsageCount(oldName);
    onRenameCategory(oldName, cleaned, updatePastExpenses);
    setEditingCat(null);
    setFormError(null);
    showNotice(
      updatePastExpenses && count > 0
        ? `Renamed "${oldDisplay}" to "${cleaned}" and updated ${count} past expense(s).`
        : `Renamed "${oldDisplay}" to "${cleaned}".`,
      'success'
    );
  };

  const handleRequestDelete = (cat: string) => {
    setEditingCat(null);
    setFormError(null);
    setConfirmDeleteCat(cat);
    const fallback =
      categories.find(
        (c) =>
          getExpenseCategoryComparisonKey(c) !== getExpenseCategoryComparisonKey(cat) &&
          getExpenseCategoryComparisonKey(c) === 'miscellaneous'
      ) ||
      categories.find(
        (c) => getExpenseCategoryComparisonKey(c) !== getExpenseCategoryComparisonKey(cat)
      ) ||
      'Miscellaneous';
    setReassignTarget(fallback);
  };

  const handleConfirmDelete = (cat: string) => {
    const count = getUsageCount(cat);
    onDeleteCategory(cat, count > 0 ? reassignTarget : undefined);
    setConfirmDeleteCat(null);
    showNotice(
      count > 0
        ? `Removed "${cat}" and moved ${count} expense(s) to "${formatExpenseCategoryLabel(reassignTarget)}".`
        : `Removed unused custom category "${cat}".`,
      'success',
      count === 0 ? cat : undefined
    );
  };

  const handleUndoDelete = () => {
    if (!toast?.undoCategoryName) return;
    const restoreName = toast.undoCategoryName;
    const exists = categories.some(
      (c) => getExpenseCategoryComparisonKey(c) === getExpenseCategoryComparisonKey(restoreName)
    );
    if (!exists) {
      onAddCategory(restoreName);
    }
    setToast({ text: `Restored custom category "${restoreName}".`, type: 'success' });
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-white">
                Manage Expense Categories
              </h3>
              <p className="text-xs text-slate-400">
                Add, rename, or remove custom expense categories saved per store
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Expense Categories Manager"
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Add New Category Bar */}
          <form
            onSubmit={handleAddSubmit}
            className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
          >
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Add New Expense Category
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={64}
                value={newCategoryName}
                onChange={(e) => {
                  setNewCategoryName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. Security & CCTV, Marketing, Packaging, Licenses..."
                className="flex-1 bg-slate-900 border border-slate-700 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none font-medium"
              />
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-extrabold px-4 py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Category</span>
              </button>
            </div>
            {formError && (
              <div className="text-[11px] text-rose-300 bg-rose-950/70 border border-rose-500/40 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>

          {/* Status Toast / Undo Banner */}
          {toast && (
            <div
              className={`rounded-2xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs font-semibold ${
                toast.type === 'error'
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                  : 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">{toast.text}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {toast.undoCategoryName && (
                  <button
                    type="button"
                    onClick={handleUndoDelete}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Search & Restore Defaults Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${categories.length} categories...`}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            {missingDefaultsCount > 0 && onRestoreDefaults && (
              <button
                type="button"
                onClick={() => {
                  onRestoreDefaults();
                  showNotice(`Restored ${missingDefaultsCount} missing default category/categories.`, 'success');
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold text-[11px] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Missing Defaults ({missingDefaultsCount})</span>
              </button>
            )}
          </div>

          {/* Category List */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {filteredCategories.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                No expense categories matching &quot;{searchQuery}&quot;.
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const isDefault = isDefaultExpenseCategory(cat);
                const displayLabel = formatExpenseCategoryLabel(cat);
                const style = getExpenseCategoryStyle(cat);
                const count = getUsageCount(cat);
                const isEditing = editingCat === cat;
                const isConfirmingDelete = confirmDeleteCat === cat;

                return (
                  <div key={cat} className="p-3.5 space-y-2.5 hover:bg-slate-800/30 transition">
                    {isEditing ? (
                      <div className="space-y-2.5 bg-slate-900/90 border border-sky-500/40 rounded-xl p-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            maxLength={64}
                            autoFocus
                            value={editCatInput}
                            onChange={(e) => {
                              setEditCatInput(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveRename(cat);
                              } else if (e.key === 'Escape') {
                                setEditingCat(null);
                              }
                            }}
                            className="flex-1 bg-slate-950 border border-slate-700 focus:border-sky-500 rounded-lg px-3 py-1.5 text-white font-semibold focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSaveRename(cat)}
                              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCat(null);
                                setFormError(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>

                        {count > 0 && (
                          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={updatePastExpenses}
                              onChange={(e) => setUpdatePastExpenses(e.target.checked)}
                              className="rounded border-slate-600 bg-slate-950 text-sky-500 focus:ring-sky-500"
                            />
                            <span>
                              Also update <strong className="text-sky-300">{count}</strong> matching past expense record(s) so reports &amp; calendars stay consistent
                            </span>
                          </label>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: style.fill }}
                          />
                          <span className="font-bold text-slate-100 text-sm truncate">
                            {displayLabel}
                          </span>
                          {isDefault ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-semibold">
                              <Lock className="w-2.5 h-2.5 text-slate-400" />
                              <span>Default</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-[10px] font-bold">
                              Custom
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-400">
                            {count} {count === 1 ? 'record' : 'records'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onSelectCategory && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCategory(cat);
                                onClose();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] transition cursor-pointer"
                            >
                              Use
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartEdit(cat)}
                            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-sky-300 border border-slate-700/70 transition cursor-pointer"
                            title={`Rename "${displayLabel}"`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {!isDefault && (
                            <button
                              type="button"
                              onClick={() => handleRequestDelete(cat)}
                              className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-700/70 hover:border-rose-700/60 transition cursor-pointer"
                              title={
                                count > 0
                                  ? `Reassign ${count} expense(s) and remove "${displayLabel}"`
                                  : `Delete custom category "${displayLabel}"`
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Quick Delete Confirmation Row */}
                    {isConfirmingDelete && (
                      <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 space-y-2.5">
                        <div className="flex items-start gap-2 text-rose-200">
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-bold text-xs">
                              {count > 0
                                ? `"${displayLabel}" is used by ${count} past expense record(s).`
                                : `Delete unused custom category "${displayLabel}"?`}
                            </p>
                            {count > 0 && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className="text-[11px] text-slate-300">Move records to:</span>
                                <select
                                  value={reassignTarget}
                                  onChange={(e) => setReassignTarget(e.target.value)}
                                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-100 focus:outline-none"
                                >
                                  {categories
                                    .filter(
                                      (c) =>
                                        getExpenseCategoryComparisonKey(c) !==
                                        getExpenseCategoryComparisonKey(cat)
                                    )
                                    .map((c) => (
                                      <option key={c} value={c}>
                                        {formatExpenseCategoryLabel(c)}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCat(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] transition cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(cat)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] transition cursor-pointer"
                          >
                            {count > 0 ? 'Move & Remove' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-400">
            {categories.length} {categories.length === 1 ? 'category' : 'categories'} configured
          </span>
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold px-5 py-2 rounded-xl text-xs transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
