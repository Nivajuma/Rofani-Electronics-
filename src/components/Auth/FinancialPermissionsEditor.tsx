import React from 'react';
import { Receipt, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { WorkerFinancialPermissions } from '../../types';
import {
  FINANCIAL_ROLE_PRESETS,
  WORKER_FINANCIAL_PERMISSION_DEFINITIONS,
  FinancialPermissionDefinition,
} from '../../utils/permissions';

interface FinancialPermissionsEditorProps {
  value: WorkerFinancialPermissions;
  onChange: (next: WorkerFinancialPermissions) => void;
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

const isPresetActive = (
  current: WorkerFinancialPermissions,
  preset: WorkerFinancialPermissions
): boolean => {
  return WORKER_FINANCIAL_PERMISSION_DEFINITIONS.every(
    (def) => Boolean(current[def.key]) === Boolean(preset[def.key])
  );
};

export const FinancialPermissionsEditor: React.FC<FinancialPermissionsEditorProps> = ({
  value,
  onChange,
  compact = false,
  onNotify,
}) => {
  const financialDefs = WORKER_FINANCIAL_PERMISSION_DEFINITIONS.filter(
    (def) => def.group === 'financial_reports'
  );
  const expenseDefs = WORKER_FINANCIAL_PERMISSION_DEFINITIONS.filter(
    (def) => def.group === 'expense_controls'
  );
  const supplierImportDefs = WORKER_FINANCIAL_PERMISSION_DEFINITIONS.filter(
    (def) => def.group === 'suppliers_import'
  );
  const enabledCount = WORKER_FINANCIAL_PERMISSION_DEFINITIONS.filter((def) =>
    Boolean(value[def.key])
  ).length;
  const financialOnCount = financialDefs.filter((def) => Boolean(value[def.key])).length;
  const expenseOnCount = expenseDefs.filter((def) => Boolean(value[def.key])).length;
  const supplierImportOnCount = supplierImportDefs.filter((def) => Boolean(value[def.key])).length;

  const handleToggle = (key: keyof WorkerFinancialPermissions, nextVal: boolean) => {
    const next: WorkerFinancialPermissions = {
      ...value,
      [key]: nextVal,
    };
    if (
      key === 'canAddDailyExpense' ||
      key === 'canViewOwnExpenses' ||
      key === 'canViewAllExpenses' ||
      key === 'canEditOrDeleteExpenses'
    ) {
      next.canManageExpenses = Boolean(
        next.canAddDailyExpense ||
          next.canViewOwnExpenses ||
          next.canViewAllExpenses ||
          next.canEditOrDeleteExpenses
      );
    }
    onChange(next);
  };

  const renderToggleGrid = (defs: FinancialPermissionDefinition[]) => (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-1.5' : 'gap-2'}`}>
      {defs.map((def) => {
        const isEnabled = Boolean(value[def.key]);
        return (
          <button
            key={def.key}
            type="button"
            role="switch"
            aria-checked={isEnabled}
            onClick={() => handleToggle(def.key, !isEnabled)}
            className={`w-full text-left ${
              compact ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'
            } border flex items-center justify-between gap-2 transition cursor-pointer ${
              isEnabled
                ? def.group === 'expense_controls'
                  ? 'bg-amber-950/35 border-amber-700/55 hover:border-amber-500/75'
                  : 'bg-emerald-950/35 border-emerald-700/55 hover:border-emerald-500/75'
                : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div
                className={`${
                  compact ? 'text-[11px]' : 'text-xs'
                } font-bold leading-tight ${
                  isEnabled
                    ? def.group === 'expense_controls'
                      ? 'text-amber-200'
                      : 'text-emerald-200'
                    : 'text-slate-300'
                }`}
              >
                {def.label}
              </div>
              <div
                className={`text-[10px] text-slate-400 leading-snug ${
                  compact ? 'line-clamp-1' : 'mt-0.5'
                }`}
              >
                {def.description}
              </div>
            </div>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                isEnabled
                  ? def.group === 'expense_controls'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                  : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  isEnabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`rounded-2xl border border-emerald-700/50 bg-slate-900/75 overflow-hidden ${
        compact ? 'p-2.5 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-100">
                Financial &amp; Reports
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {enabledCount} / {WORKER_FINANCIAL_PERMISSION_DEFINITIONS.length} ON
              </span>
            </div>
            {!compact && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                Split per worker and saved directly to Firestore. Pick a preset or toggle individually.
              </p>
            )}
          </div>
        </div>
        <span className="text-[10px] font-semibold text-slate-400 shrink-0">
          Owner Only
        </span>
      </div>

      {/* 3 Quick Role Presets */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Presets:
        </span>
        {FINANCIAL_ROLE_PRESETS.map((preset) => {
          const active = isPresetActive(value, preset.permissions);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChange({ ...preset.permissions });
                onNotify?.(`Applied "${preset.label}" permission preset.`);
              }}
              title={preset.description}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                active
                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500/60 hover:text-emerald-200'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Section 1: Financial & Reports (7 toggles) */}
      <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
            <TrendingUp className="w-3 h-3" />
            Financial &amp; Reports
          </span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            {financialOnCount} / {financialDefs.length}
          </span>
        </div>
        {renderToggleGrid(financialDefs)}
      </div>

      {/* Section 2: Split Expense Controls (4 toggles) */}
      <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
            <Receipt className="w-3 h-3" />
            Expense Controls
          </span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            {expenseOnCount} / {expenseDefs.length}
          </span>
        </div>
        {renderToggleGrid(expenseDefs)}
      </div>

      {/* Section 3: Suppliers, Payments Out & Bulk Import */}
      <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
            <ShieldCheck className="w-3 h-3" />
            Suppliers, Payments &amp; Bulk Import
          </span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            {supplierImportOnCount} / {supplierImportDefs.length}
          </span>
        </div>
        {renderToggleGrid(supplierImportDefs)}
      </div>
    </div>
  );
};
