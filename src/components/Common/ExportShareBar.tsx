import React from 'react';
import { Download, Printer, Share2 } from 'lucide-react';

export interface ExportShareBarProps {
  activeAction: string | null;
  isBusy?: boolean;
  onExportPdf?: () => void;
  onExportExcel?: () => void;
  onShare?: () => void;
  pdfLabel?: string;
  excelLabel?: string;
  shareLabel?: string;
  pdfActiveLabel?: string;
  excelActiveLabel?: string;
  shareActiveLabel?: string;
  /** Layout variant: 'docked' (3-col full-width grid) or 'inline' (compact flex buttons) */
  variant?: 'docked' | 'inline';
  /** Dark or light surface styling for docked footer wrapper */
  theme?: 'dark' | 'light';
  /** Optional key overrides when multiple groups share one hook */
  actionKeys?: {
    pdf?: string;
    excel?: string;
    share?: string;
  };
  disabled?: boolean;
  className?: string;
}

export const DownProgressLabel: React.FC<{ text: string }> = ({ text }) => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap">
    <span className="inline-block animate-bounce font-black leading-none" aria-hidden="true">
      ↓
    </span>
    <span>{text}</span>
  </span>
);

export const ExportShareBar: React.FC<ExportShareBarProps> = ({
  activeAction,
  isBusy = activeAction !== null,
  onExportPdf,
  onExportExcel,
  onShare,
  pdfLabel = 'PDF',
  excelLabel = 'Excel',
  shareLabel = 'Share',
  pdfActiveLabel = 'PDF...',
  excelActiveLabel = 'Excel...',
  shareActiveLabel = 'Sharing...',
  variant = 'docked',
  theme = 'dark',
  actionKeys,
  disabled = false,
  className = '',
}) => {
  const pdfKey = actionKeys?.pdf ?? 'pdf';
  const excelKey = actionKeys?.excel ?? 'excel';
  const shareKey = actionKeys?.share ?? 'share';

  const isPdfActive = activeAction === pdfKey;
  const isExcelActive = activeAction === excelKey;
  const isShareActive = activeAction === shareKey;

  const buttonsCount =
    (onExportPdf ? 1 : 0) + (onExportExcel ? 1 : 0) + (onShare ? 1 : 0);
  if (buttonsCount === 0) return null;

  if (variant === 'inline') {
    return (
      <div className={`flex items-center gap-1.5 flex-wrap ${className}`}>
        {onExportPdf && (
          <button
            type="button"
            onClick={onExportPdf}
            disabled={disabled || isBusy}
            aria-busy={isPdfActive}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition shadow-sm cursor-pointer whitespace-nowrap disabled:cursor-not-allowed ${
              isPdfActive
                ? 'bg-rose-700 ring-2 ring-rose-300/60'
                : 'bg-rose-600 hover:bg-rose-500 disabled:opacity-50'
            }`}
          >
            {isPdfActive ? (
              <DownProgressLabel text={pdfActiveLabel} />
            ) : (
              <>
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>{pdfLabel}</span>
              </>
            )}
          </button>
        )}

        {onExportExcel && (
          <button
            type="button"
            onClick={onExportExcel}
            disabled={disabled || isBusy}
            aria-busy={isExcelActive}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition shadow-sm cursor-pointer whitespace-nowrap disabled:cursor-not-allowed ${
              isExcelActive
                ? 'bg-emerald-700 ring-2 ring-emerald-300/60'
                : 'bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50'
            }`}
          >
            {isExcelActive ? (
              <DownProgressLabel text={excelActiveLabel} />
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{excelLabel}</span>
              </>
            )}
          </button>
        )}

        {onShare && (
          <button
            type="button"
            onClick={onShare}
            disabled={disabled || isBusy}
            aria-busy={isShareActive}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition shadow-sm cursor-pointer whitespace-nowrap disabled:cursor-not-allowed ${
              isShareActive
                ? 'bg-sky-700 ring-2 ring-sky-300/60'
                : 'bg-sky-600 hover:bg-sky-500 disabled:opacity-50'
            }`}
          >
            {isShareActive ? (
              <DownProgressLabel text={shareActiveLabel} />
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>{shareLabel}</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  const gridColsClass =
    buttonsCount === 3
      ? 'grid-cols-3'
      : buttonsCount === 2
      ? 'grid-cols-2'
      : 'grid-cols-1';

  return (
    <div
      className={`print:hidden w-full border-t px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] z-40 shadow-lg shrink-0 flex flex-col gap-2 ${
        theme === 'dark'
          ? 'bg-slate-900 border-slate-800'
          : 'bg-white border-slate-200'
      } ${className}`}
    >
      <span
        className={`text-xs font-semibold ${
          theme === 'dark' ? 'text-slate-400' : 'text-slate-600'
        }`}
      >
        Export &amp; Share Options:
      </span>
      <div className={`grid ${gridColsClass} gap-2 w-full`}>
        {onExportPdf && (
          <button
            type="button"
            onClick={onExportPdf}
            disabled={disabled || isBusy}
            aria-busy={isPdfActive}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed ${
              isPdfActive
                ? 'bg-rose-700 ring-2 ring-rose-300/60 scale-[0.99]'
                : 'bg-rose-600 hover:bg-rose-700 active:scale-95 disabled:opacity-50'
            }`}
          >
            {isPdfActive ? (
              <DownProgressLabel text={pdfActiveLabel} />
            ) : (
              <>
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>{pdfLabel}</span>
              </>
            )}
          </button>
        )}

        {onExportExcel && (
          <button
            type="button"
            onClick={onExportExcel}
            disabled={disabled || isBusy}
            aria-busy={isExcelActive}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed ${
              isExcelActive
                ? 'bg-emerald-700 ring-2 ring-emerald-300/60 scale-[0.99]'
                : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50'
            }`}
          >
            {isExcelActive ? (
              <DownProgressLabel text={excelActiveLabel} />
            ) : (
              <>
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{excelLabel}</span>
              </>
            )}
          </button>
        )}

        {onShare && (
          <button
            type="button"
            onClick={onShare}
            disabled={disabled || isBusy}
            aria-busy={isShareActive}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed ${
              isShareActive
                ? 'bg-sky-700 ring-2 ring-sky-300/60 scale-[0.99]'
                : 'bg-sky-600 hover:bg-sky-700 active:scale-95 disabled:opacity-50'
            }`}
          >
            {isShareActive ? (
              <DownProgressLabel text={shareActiveLabel} />
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>{shareLabel}</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
