import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X, ExternalLink, ShieldCheck, Copy, Check, AlertCircle } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallPwaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallPwaModal: React.FC<InstallPwaModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const [copied, setCopied] = useState<boolean>(false);

  const isInsideAiStudio =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('aistudio') ||
      window.location.hostname.includes('ais-dev-'));

  const standaloneUrl =
    typeof window !== 'undefined'
      ? isInsideAiStudio
        ? window.location.href
        : `${window.location.origin}/`
      : '/';

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    await promptInstall();
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(standaloneUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenStandalone = () => {
    if (isInsideAiStudio) {
      window.open(standaloneUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = standaloneUrl;
    }
  };

  return (
    <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl p-5 sm:p-6 pb-28 sm:pb-6 space-y-5 max-h-[92dvh] overflow-y-auto my-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-100 text-base">Install Rofani POS on Phone</h3>
              <p className="text-xs text-slate-400">Runs as 1 dedicated app — stops extra Chrome tabs</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* One-App Guidance / Copy Link */}
        <div className="bg-gradient-to-r from-amber-950/90 to-slate-900 border border-amber-800/80 p-4 rounded-2xl space-y-3">
          <div className="flex items-start gap-2 text-amber-300">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold">
                {isInsideAiStudio ? 'Avoid Installing "Google AI Studio" Shell' : 'Use 1 Installed App (Close Extra Chrome Tabs)'}
              </h4>
              <p className="text-[11px] text-amber-200/90 leading-relaxed">
                {isInsideAiStudio
                  ? 'If you are currently inside the AI Studio editor window, open the standalone app first before adding to home screen.'
                  : 'Having 10–15 tabs of Rofani POS open in Chrome wastes your Firestore daily quota. Install it once to your home screen, close the old Chrome tabs, and open only the Rofani POS app icon.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {isInsideAiStudio && (
              <button
                onClick={handleOpenStandalone}
                className="flex-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-sky-500/20 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" /> Open Standalone App Tab
              </button>
            )}
            <button
              onClick={handleCopyLink}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
              {copied ? 'Copied App Link!' : 'Copy App Link'}
            </button>
          </div>
        </div>

        {/* Browser Direct Prompt Trigger if available */}
        {isInstallable && !isInstalled && (
          <div className="bg-gradient-to-r from-sky-950 to-blue-950 border border-sky-800/80 p-4 rounded-2xl flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Download className="w-4 h-4 text-sky-400" /> Direct One-Tap Installation
              </div>
              <p className="text-[11px] text-slate-300">Tap "Install Now" to add Rofani POS to your home screen.</p>
            </div>
            <button
              onClick={handleInstallClick}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-4 py-2 rounded-xl text-xs transition shadow-lg shadow-emerald-500/20 shrink-0 cursor-pointer"
            >
              Install Now
            </button>
          </div>
        )}

        {isInstalled && (
          <div className="bg-emerald-950/80 border border-emerald-800 text-emerald-300 p-4 rounded-2xl text-xs flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            <div>
              <div className="font-bold text-sm">App Installed!</div>
              <p className="text-[11px] text-emerald-200">You are running Rofani POS as 1 standalone phone application.</p>
            </div>
          </div>
        )}

        {/* Step-by-Step Mobile Instructions */}
        <div className="space-y-3 text-xs">
          {/* Android Chrome Instructions */}
          <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
            <div className="font-extrabold text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-400" /> Android Phones (Google Chrome)
              </span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono">Chrome</span>
            </div>
            <ol className="list-decimal list-inside text-slate-300 space-y-1 text-[11px] pl-1">
              <li>Close any duplicate Rofani POS tabs in Chrome mobile, leaving just 1 tab open.</li>
              <li>In Chrome, tap the <strong>3 dots menu (⋮)</strong> at the top-right.</li>
              <li>Tap <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.</li>
              <li>Open Rofani POS from your phone Home Screen icon from now on (1 single app window!).</li>
            </ol>
          </div>

          {/* iPhone Safari Instructions */}
          <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
            <div className="font-extrabold text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Share className="w-4 h-4 text-sky-400" /> iPhones & iPads (Apple Safari)
              </span>
              <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded font-mono">Safari</span>
            </div>
            <ol className="list-decimal list-inside text-slate-300 space-y-1 text-[11px] pl-1">
              <li>Open the standalone app link in <strong>Safari browser</strong> on your iPhone.</li>
              <li>Tap the <strong>Share button</strong> (<Share className="w-3 h-3 inline mx-0.5 text-sky-400" /> square with arrow up).</li>
              <li>Scroll down and tap <strong>"Add to Home Screen"</strong> (<PlusSquare className="w-3 h-3 inline mx-0.5 text-sky-400" />).</li>
              <li>Tap <strong>Add</strong>. Launch ROFANI POS directly from your iPhone home screen anytime!</li>
            </ol>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Standalone PWA & Offline Support
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold transition"
          >
            Got It
          </button>
        </div>

      </div>
    </div>
  );
};
