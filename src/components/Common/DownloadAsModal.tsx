import React, { useEffect, useRef } from 'react';
import { ArrowDown, Download, FileSpreadsheet, FileText, Share2, X } from 'lucide-react';
import { DownProgressLabel } from './ExportShareBar';

export interface HeaderDownloadButtonProps {
  onClick: () => void;
  isBusy?: boolean;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  className?: string;
  variant?: 'icon' | 'pill';
  label?: string;
}

/**
 * Clean top-right header download (↓) icon trigger for reports and views.
 * Opens the shared "Download As!" modal with EXCEL, PDF, and SHARE options.
 */
export const HeaderDownloadButton: React.FC<HeaderDownloadButtonProps> = ({
  onClick,
  isBusy = false,
  disabled = false,
  title = 'Download As!',
  ariaLabel = 'Download As!',
  className = '',
  variant = 'icon',
  label = 'Download',
}) => {
  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        className={`print:hidden h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 whitespace-nowrap ${className}`}
      >
        <Download className={`w-4 h-4 shrink-0 ${isBusy ? 'animate-bounce' : ''}`} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      className={`print:hidden w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 hover:text-white flex items-center justify-center transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${className}`}
    >
      <Download className={`w-4 h-4 ${isBusy ? 'animate-bounce' : ''}`} />
    </button>
  );
};

export interface DownloadAsModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  activeAction: string | null;
  isBusy?: boolean;
  actionKeys?: {
    excel?: string;
    pdf?: string;
    share?: string;
  };
  onExportExcel?: () => void | Promise<void>;
  onExportPdf?: () => void | Promise<void>;
  onShare?: () => void | Promise<void>;
  excelActiveLabel?: string;
  pdfActiveLabel?: string;
  shareActiveLabel?: string;
  autoCloseOnComplete?: boolean;
}

/**
 * Unified "Download As!" modal triggered by the header ↓ icon across reports and views.
 * Shows three option cards (EXCEL, PDF, SHARE) with a live ↓ download/progress indicator
 * while generating files or preparing the share sheet.
 */
export const DownloadAsModal: React.FC<DownloadAsModalProps> = ({
  isOpen,
  onClose,
  title = 'Download As!',
  subtitle,
  activeAction,
  isBusy = activeAction !== null,
  actionKeys,
  onExportExcel,
  onExportPdf,
  onShare,
  excelActiveLabel = 'Exporting Excel...',
  pdfActiveLabel = 'Exporting PDF...',
  shareActiveLabel = 'Sharing...',
  autoCloseOnComplete = true,
}) => {
  const wasBusyRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasBusyRef.current = false;
      return;
    }
    if (isBusy) {
      wasBusyRef.current = true;
    } else if (wasBusyRef.current && autoCloseOnComplete) {
      wasBusyRef.current = false;
      onClose();
    }
  }, [isOpen, isBusy, autoCloseOnComplete, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  const excelKey = actionKeys?.excel ?? 'excel';
  const pdfKey = actionKeys?.pdf ?? 'pdf';
  const shareKey = actionKeys?.share ?? 'share';

  const isExcelActive = activeAction === excelKey;
  const isPdfActive = activeAction === pdfKey;
  const isShareActive = activeAction === shareKey;

  return (
    <div
      className="print:hidden fixed inset-0 z-[140] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
      onClick={() => {
        if (!isBusy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-as-modal-title"
    >
      <div
        className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 py-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="download-as-modal-title"
                className="font-extrabold text-base text-white tracking-tight truncate"
              >
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option Cards */}
        <div className="p-4 space-y-2.5">
          {onExportExcel && (
            <button
              type="button"
              disabled={isBusy}
              aria-busy={isExcelActive}
              onClick={() => onExportExcel()}
              className={`w-full p-3.5 rounded-xl border text-left transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-not-allowed ${
                isExcelActive
                  ? 'bg-emerald-950/90 border-emerald-500 ring-2 ring-emerald-400/40'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 hover:border-emerald-500/60 disabled:opacity-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  {isExcelActive ? (
                    <div className="font-extrabold text-sm text-emerald-300">
                      <DownProgressLabel text={excelActiveLabel} />
                    </div>
                  ) : (
                    <>
                      <div className="font-extrabold text-sm text-white tracking-wide">EXCEL</div>
                      <div className="text-[11px] text-slate-400">Spreadsheet format</div>
                    </>
                  )}
                </div>
              </div>
              <ArrowDown
                className={`w-4 h-4 text-emerald-400 shrink-0 ${
                  isExcelActive ? 'animate-bounce' : ''
                }`}
              />
            </button>
          )}

          {onExportPdf && (
            <button
              type="button"
              disabled={isBusy}
              aria-busy={isPdfActive}
              onClick={() => onExportPdf()}
              className={`w-full p-3.5 rounded-xl border text-left transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-not-allowed ${
                isPdfActive
                  ? 'bg-rose-950/90 border-rose-500 ring-2 ring-rose-400/40'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 hover:border-rose-500/60 disabled:opacity-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  {isPdfActive ? (
                    <div className="font-extrabold text-sm text-rose-300">
                      <DownProgressLabel text={pdfActiveLabel} />
                    </div>
                  ) : (
                    <>
                      <div className="font-extrabold text-sm text-white tracking-wide">PDF</div>
                      <div className="text-[11px] text-slate-400">Document format</div>
                    </>
                  )}
                </div>
              </div>
              <ArrowDown
                className={`w-4 h-4 text-rose-400 shrink-0 ${isPdfActive ? 'animate-bounce' : ''}`}
              />
            </button>
          )}

          {onShare && (
            <button
              type="button"
              disabled={isBusy}
              aria-busy={isShareActive}
              onClick={() => onShare()}
              className={`w-full p-3.5 rounded-xl border text-left transition flex items-center justify-between gap-3 cursor-pointer disabled:cursor-not-allowed ${
                isShareActive
                  ? 'bg-sky-950/90 border-sky-500 ring-2 ring-sky-400/40'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 hover:border-sky-500/60 disabled:opacity-50'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  {isShareActive ? (
                    <div className="font-extrabold text-sm text-sky-300">
                      <DownProgressLabel text={shareActiveLabel} />
                    </div>
                  ) : (
                    <>
                      <div className="font-extrabold text-sm text-white tracking-wide">SHARE</div>
                      <div className="text-[11px] text-slate-400">Share report / summary</div>
                    </>
                  )}
                </div>
              </div>
              <ArrowDown
                className={`w-4 h-4 text-sky-400 shrink-0 ${isShareActive ? 'animate-bounce' : ''}`}
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
