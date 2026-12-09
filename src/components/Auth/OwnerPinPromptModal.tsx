import React, { useState, useEffect } from 'react';
import { Lock, KeyRound, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { User } from '../../types';
import { verifyStoreOwnerPin } from '../../utils/permissions';

interface OwnerPinPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthorized: (authorizedBy?: User) => void;
  allUsers: User[];
  masterPin?: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
}

export const OwnerPinPromptModal: React.FC<OwnerPinPromptModalProps> = ({
  isOpen,
  onClose,
  onAuthorized,
  allUsers,
  masterPin,
  title = 'Store Owner PIN Required',
  description = 'Enter the Store Owner / Admin PIN to unlock this restricted action.',
  confirmLabel = 'Verify & Unlock',
}) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPinInput('');
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const tryAuthorize = (candidatePin: string) => {
    const clean = candidatePin.trim();
    if (!clean) {
      setErrorMsg('Please enter the Store Owner PIN.');
      return;
    }

    const result = verifyStoreOwnerPin(clean, allUsers, masterPin);
    if (result.valid) {
      setErrorMsg('');
      setSuccessMsg(
        result.authorizedBy
          ? `Authorized by ${result.authorizedBy.name}`
          : 'Store Owner PIN verified'
      );
      window.setTimeout(() => {
        onAuthorized(result.authorizedBy);
      }, 250);
    } else {
      setErrorMsg('Invalid Store Owner PIN. Only the Store Owner or Admin can unlock this.');
      setPinInput('');
    }
  };

  const handleDigit = (digit: string) => {
    if (successMsg) return;
    setErrorMsg('');
    if (pinInput.length < 8) {
      const next = pinInput + digit;
      setPinInput(next);
      if (next.length >= 4) {
        const result = verifyStoreOwnerPin(next, allUsers, masterPin);
        if (result.valid) {
          setSuccessMsg(
            result.authorizedBy
              ? `Authorized by ${result.authorizedBy.name}`
              : 'Store Owner PIN verified'
          );
          window.setTimeout(() => {
            onAuthorized(result.authorizedBy);
          }, 250);
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    tryAuthorize(pinInput);
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-pin-modal-title"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden text-slate-100">
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 bg-slate-900">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="owner-pin-modal-title" className="text-sm font-extrabold text-white truncate">
                {title}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer shrink-0"
            aria-label="Close PIN prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
              <span>Store Owner PIN</span>
            </label>
            <div className="flex items-center justify-center gap-3 py-3 bg-slate-950 border border-slate-800 rounded-2xl">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                    pinInput.length > idx
                      ? 'bg-amber-400 scale-110 shadow-sm shadow-amber-400/40'
                      : 'border-2 border-slate-700 bg-slate-900'
                  }`}
                />
              ))}
              {pinInput.length > 4 && (
                <span className="text-xs font-mono font-bold text-amber-400 ml-1">
                  +{pinInput.length - 4}
                </span>
              )}
            </div>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => {
                setErrorMsg('');
                setPinInput(e.target.value);
              }}
              placeholder="Or type PIN..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-center text-sm font-mono tracking-widest text-white placeholder:text-slate-600 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs p-2.5 rounded-xl flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs p-2.5 rounded-xl flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-amber-500/20 text-white font-extrabold text-base transition cursor-pointer border border-slate-700/80"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setErrorMsg('');
              }}
              className="h-11 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer border border-slate-800"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-amber-500/20 text-white font-extrabold text-base transition cursor-pointer border border-slate-700/80"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => {
                setPinInput((prev) => prev.slice(0, -1));
                setErrorMsg('');
              }}
              className="h-11 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer border border-slate-800"
            >
              Delete
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!pinInput.trim() || Boolean(successMsg)}
              className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
