import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Loader2,
  Package,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import {
  CANONICAL_PERMISSION_DEFINITIONS,
  CANONICAL_PERMISSION_GROUPS,
  CANONICAL_ROLE_PRESETS,
  CanonicalPermissionGroup,
  CanonicalPermissionGroupId,
  CanonicalPermissionKey,
  CanonicalPermissionsMap,
} from '../../utils/permissions';

export type WorkerSaveStatus = 'idle' | 'saving' | 'saved' | 'offline_queued' | 'error';

export interface WorkerSaveStatusBadgeProps {
  status: WorkerSaveStatus;
  onRetry?: () => void;
  className?: string;
}

/**
 * Compact header status indicator for instant auto-save (replaces per-worker Save button).
 */
export const WorkerSaveStatusBadge: React.FC<WorkerSaveStatusBadgeProps> = ({
  status,
  onRetry,
  className = '',
}) => {
  if (status === 'idle') return null;

  if (status === 'saving') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-950/70 border border-sky-700/60 text-sky-300 shrink-0 ${className}`}
      >
        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
        <span>Saving...</span>
      </span>
    );
  }

  if (status === 'saved') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 shrink-0 ${className}`}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Saved</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/70 border border-amber-700/60 text-amber-300 shrink-0 ${className}`}
    >
      <CloudOff className="w-3 h-3 shrink-0" />
      <span>{status === 'error' ? 'Sync failed' : 'Offline queued'}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="ml-0.5 inline-flex items-center gap-0.5 underline hover:text-amber-100 cursor-pointer"
          title="Retry syncing worker permissions now"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          <span>Retry</span>
        </button>
      )}
    </span>
  );
};

interface CanonicalWorkerPermissionsEditorProps {
  value: CanonicalPermissionsMap;
  onPatch: (patch: Partial<CanonicalPermissionsMap>) => void;
  compact?: boolean;
  isOwnerProtected?: boolean;
  saveStatus?: WorkerSaveStatus;
  onRetrySave?: () => void;
  onNotify?: (message: string) => void;
}

const isPresetActive = (
  current: CanonicalPermissionsMap,
  preset: CanonicalPermissionsMap
): boolean =>
  CANONICAL_PERMISSION_DEFINITIONS.every(
    (def) => Boolean(current[def.key]) === Boolean(preset[def.key])
  );

const GROUP_ACCENT_STYLES: Record<
  CanonicalPermissionGroup['accent'],
  {
    headerText: string;
    cardOn: string;
    labelOn: string;
    trackOn: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  emerald: {
    headerText: 'text-emerald-300',
    cardOn: 'bg-emerald-950/35 border-emerald-700/55 hover:border-emerald-500/75',
    labelOn: 'text-emerald-200',
    trackOn: 'bg-emerald-500',
    Icon: TrendingUp,
  },
  indigo: {
    headerText: 'text-indigo-300',
    cardOn: 'bg-indigo-950/35 border-indigo-700/55 hover:border-indigo-500/75',
    labelOn: 'text-indigo-200',
    trackOn: 'bg-indigo-500',
    Icon: Tag,
  },
  amber: {
    headerText: 'text-amber-300',
    cardOn: 'bg-amber-950/35 border-amber-700/55 hover:border-amber-500/75',
    labelOn: 'text-amber-200',
    trackOn: 'bg-amber-500',
    Icon: Receipt,
  },
  sky: {
    headerText: 'text-sky-300',
    cardOn: 'bg-sky-950/35 border-sky-700/55 hover:border-sky-500/75',
    labelOn: 'text-sky-200',
    trackOn: 'bg-sky-500',
    Icon: Package,
  },
};

export const CanonicalWorkerPermissionsEditor: React.FC<CanonicalWorkerPermissionsEditorProps> = ({
  value,
  onPatch,
  compact = false,
  isOwnerProtected = false,
  saveStatus = 'idle',
  onRetrySave,
  onNotify,
}) => {
  const [expandedGroups, setExpandedGroups] = useState<Record<CanonicalPermissionGroupId, boolean>>(
    () =>
      compact
        ? { sales_history: false, pricing_margins: false, expenses: false, stock_suppliers: false }
        : { sales_history: true, pricing_margins: false, expenses: false, stock_suppliers: false }
  );

  const totalCount = CANONICAL_PERMISSION_DEFINITIONS.length;
  const enabledCount = CANONICAL_PERMISSION_DEFINITIONS.filter((d) =>
    Boolean(value[d.key])
  ).length;

  const toggleGroup = (id: CanonicalPermissionGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleKey = (key: CanonicalPermissionKey, nextVal: boolean) => {
    if (isOwnerProtected) {
      onNotify?.('Store owner retains full access.');
      return;
    }
    onPatch({ [key]: nextVal });
  };

  return (
    <div
      className={`rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden min-w-0 max-w-full ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div className="p-1.5 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-100">
            Permissions
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold font-mono tabular-nums bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
            {enabledCount} / {totalCount} ON
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <WorkerSaveStatusBadge status={saveStatus} onRetry={onRetrySave} />
          {isOwnerProtected && (
            <span className="text-[10px] font-semibold text-amber-300 bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded-full">
              Protected Owner
            </span>
          )}
        </div>
      </div>

      {/* Quick Role Presets */}
      {!isOwnerProtected && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
            <Sparkles className="w-3 h-3 text-amber-400" />
            Presets:
          </span>
          {CANONICAL_ROLE_PRESETS.map((preset) => {
            const active = isPresetActive(value, preset.permissions);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onPatch({ ...preset.permissions });
                  onNotify?.(`Applied "${preset.label}" preset.`);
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
      )}

      {/* 4 Deduplicated Collapsible Sections */}
      <div className="space-y-1.5 pt-1">
        {CANONICAL_PERMISSION_GROUPS.map((group) => {
          const isOpen = Boolean(expandedGroups[group.id]);
          const onCount = group.items.filter((d) => Boolean(value[d.key])).length;
          const accent = GROUP_ACCENT_STYLES[group.accent];
          const GroupIcon = accent.Icon;

          return (
            <div
              key={group.id}
              className="rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden min-w-0"
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-slate-900/70 hover:bg-slate-800/70 transition text-left min-h-[40px] cursor-pointer"
              >
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider min-w-0 ${accent.headerText}`}
                >
                  <GroupIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{group.title}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {onCount} / {group.items.length}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-1.5 p-2' : 'gap-2 p-2.5'}`}>
                  {group.items.map((def) => {
                    const isEnabled = Boolean(value[def.key]);
                    return (
                      <button
                        key={def.key}
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        disabled={isOwnerProtected}
                        onClick={() => handleToggleKey(def.key, !isEnabled)}
                        className={`w-full text-left ${
                          compact ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'
                        } border flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          isEnabled
                            ? accent.cardOn
                            : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div
                            className={`${
                              compact ? 'text-[11px]' : 'text-xs'
                            } font-bold leading-tight ${
                              isEnabled ? accent.labelOn : 'text-slate-300'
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
                          aria-hidden="true"
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                            isEnabled ? accent.trackOn : 'bg-slate-700'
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
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
