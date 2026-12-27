import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, X, AlertCircle } from 'lucide-react';
import { User } from '../../types';
import {
  CANONICAL_PERMISSION_DEFINITIONS,
  CanonicalPermissionsMap,
  applyCanonicalPermissionUpdate,
  getCanonicalPermissionsForUser,
  isProtectedOwnerAccount,
  isShopOwnerRole,
} from '../../utils/permissions';
import {
  CanonicalWorkerPermissionsEditor,
  WorkerSaveStatus,
  WorkerSaveStatusBadge,
} from './CanonicalWorkerPermissionsEditor';

interface FlexibleWorkerPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  worker: User | null;
  onUpdateWorker: (
    updatedUser: User,
    options?: { immediate?: boolean }
  ) => void | Promise<'saved' | 'queued' | 'error'>;
  currentLoggedInUser: User;
}

export const FlexibleWorkerPermissionsModal: React.FC<FlexibleWorkerPermissionsModalProps> = ({
  isOpen,
  onClose,
  worker,
  onUpdateWorker,
  currentLoggedInUser,
}) => {
  const [draftWorker, setDraftWorker] = useState<User | null>(worker);
  const [saveStatus, setSaveStatus] = useState<WorkerSaveStatus>('idle');
  const latestDraftRef = useRef<User | null>(worker);
  const saveSeqRef = useRef(0);

  useEffect(() => {
    if (isOpen && worker) {
      setDraftWorker(worker);
      latestDraftRef.current = worker;
      setSaveStatus('idle');
    }
  }, [worker?.id, isOpen]);

  if (!isOpen || !worker || !draftWorker) return null;

  const isOwnerProtected = isProtectedOwnerAccount(worker);
  const canEdit = isShopOwnerRole(currentLoggedInUser);
  const canonicalValue = getCanonicalPermissionsForUser(draftWorker);
  const activeCount = CANONICAL_PERMISSION_DEFINITIONS.filter((d) =>
    Boolean(canonicalValue[d.key])
  ).length;
  const totalCount = CANONICAL_PERMISSION_DEFINITIONS.length;

  const persistUpdate = async (nextUser: User, immediate = false) => {
    latestDraftRef.current = nextUser;
    setDraftWorker(nextUser);
    const seq = ++saveSeqRef.current;
    setSaveStatus('saving');
    try {
      const result = await onUpdateWorker(nextUser, immediate ? { immediate: true } : undefined);
      if (saveSeqRef.current !== seq) return;
      if (result === 'queued') {
        setSaveStatus('offline_queued');
      } else if (result === 'error') {
        setSaveStatus('error');
      } else {
        setSaveStatus('saved');
      }
    } catch {
      if (saveSeqRef.current !== seq) return;
      setSaveStatus('error');
    }
  };

  const handlePatch = (patch: Partial<CanonicalPermissionsMap>) => {
    if (!canEdit || isOwnerProtected) return;
    const base = latestDraftRef.current || draftWorker;
    const nextUser = applyCanonicalPermissionUpdate(base, patch);
    void persistUpdate(nextUser);
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-3xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-800 flex items-center justify-center text-emerald-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {worker.name} — Permissions
                </h2>
                <WorkerSaveStatusBadge
                  status={saveStatus}
                  onRetry={() => {
                    if (latestDraftRef.current) {
                      void persistUpdate(latestDraftRef.current, true);
                    }
                  }}
                />
              </div>
              <p className="text-xs text-slate-400 truncate">
                {activeCount} / {totalCount} permissions ON · Changes auto-save immediately
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition shrink-0 cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 min-h-0">
          {!canEdit && (
            <div className="bg-amber-950/40 border border-amber-800/60 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p>
                Only the Store Owner / Admin can modify worker permissions. Your current session cannot edit or elevate access.
              </p>
            </div>
          )}

          <CanonicalWorkerPermissionsEditor
            value={canonicalValue}
            isOwnerProtected={isOwnerProtected || !canEdit}
            onPatch={handlePatch}
          />
        </div>

        {/* Footer (Close only — toggles auto-save) */}
        <div className="px-5 py-3.5 bg-slate-950/95 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-400">
            Active permissions: <strong className="text-emerald-400">{activeCount}</strong> / {totalCount}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
