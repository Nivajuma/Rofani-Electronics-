import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenInstallModal?: () => void;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenInstallModal,
  className = '',
}) => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();

  // Hide install UI completely once installed and running in standalone mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await promptInstall();
      if (accepted) return;
    }
    onOpenInstallModal?.();
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`h-7 px-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/50 text-emerald-300 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition active:scale-95 ${className}`}
        title={isInstallable ? 'Install Rofani POS as 1 phone app' : 'How to Install App (No more extra tabs)'}
        aria-label="Install Rofani POS App"
      >
        <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="hidden xs:inline">Install</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-md shadow-emerald-600/20 cursor-pointer shrink-0 ${className}`}
      title="Install Rofani POS as a standalone phone app (1 app, no multiple Chrome tabs)"
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{isInstallable ? 'Install App' : 'Install Mobile App'}</span>
    </button>
  );
};
