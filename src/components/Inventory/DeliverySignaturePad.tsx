import React, { useEffect, useRef, useState } from 'react';
import { PenTool, RotateCcw } from 'lucide-react';

interface DeliverySignaturePadProps {
  signerName: string;
  onSignerNameChange: (val: string) => void;
  signatureDataUrl: string;
  onSignatureChange: (dataUrl: string) => void;
  signerPlaceholder?: string;
  onInputFocus?: (el: HTMLElement | null) => void;
  onInputBlur?: () => void;
}

export const DeliverySignaturePad: React.FC<DeliverySignaturePadProps> = ({
  signerName,
  onSignerNameChange,
  signatureDataUrl,
  onSignatureChange,
  signerPlaceholder = 'Supplier / Rider / Receiving Staff name',
  onInputFocus,
  onInputBlur,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const hasStrokesRef = useRef(Boolean(signatureDataUrl));
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasDrawn, setHasDrawn] = useState(Boolean(signatureDataUrl));

  // Sync external reset (e.g. when modal opens/resets)
  useEffect(() => {
    if (!signatureDataUrl) {
      hasStrokesRef.current = false;
      setHasDrawn(false);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    } else {
      hasStrokesRef.current = true;
      setHasDrawn(true);
    }
  }, [signatureDataUrl]);

  // Size canvas sharply for HiDPI without distorting strokes on resize
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const configureCanvas = () => {
      const rect = container.getBoundingClientRect();
      const cssW = Math.max(240, Math.round(rect.width));
      const cssH = 120;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (canvas.width === targetW && canvas.height === targetH) return;

      // Preserve existing strokes if already drawn
      let snapshot: HTMLCanvasElement | null = null;
      if (hasStrokesRef.current && canvas.width > 0 && canvas.height > 0) {
        snapshot = document.createElement('canvas');
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        snapshot.getContext('2d')?.drawImage(canvas, 0, 0);
      }

      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = '#f8fafc';
      ctx.fillStyle = '#f8fafc';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (snapshot) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(snapshot, 0, 0, targetW, targetH);
        ctx.restore();
      }
    };

    configureCanvas();
    const ro = new ResizeObserver(() => configureCanvas());
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const getRelativePoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on unsupported browsers
    }

    const pt = getRelativePoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = '#f8fafc';
    ctx.fillStyle = '#f8fafc';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();

    if (!hasStrokesRef.current) {
      hasStrokesRef.current = true;
      setHasDrawn(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPointRef.current) return;

    const pt = getRelativePoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    if (hasStrokesRef.current) {
      onSignatureChange(canvas.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    isDrawingRef.current = false;
    lastPointRef.current = null;
    hasStrokesRef.current = false;
    setHasDrawn(false);
    onSignatureChange('');
  };

  return (
    <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PenTool className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-200 truncate">
            Delivery / Receiving Sign-Off (Optional)
          </span>
          {hasDrawn && (
            <span className="text-[11px] font-semibold text-emerald-400 shrink-0">
              • Signed
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasDrawn}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 text-[11px] font-medium transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-400 mb-1">
          Signer Name / Role
        </label>
        <input
          type="text"
          value={signerName}
          onFocus={(e) => onInputFocus?.(e.currentTarget)}
          onBlur={() => onInputBlur?.()}
          onChange={(e) => onSignerNameChange(e.target.value)}
          placeholder={signerPlaceholder}
          maxLength={160}
          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div
        ref={containerRef}
        className="relative w-full h-[120px] bg-slate-900 border border-slate-700 rounded-xl overflow-hidden select-none"
      >
        {!hasDrawn && (
          <div className="pointer-events-none select-none absolute inset-0 flex flex-col items-center justify-center px-4">
            <span className="text-xs font-medium text-slate-500/80">
              Sign delivery receipt here
            </span>
            <div className="w-3/4 max-w-xs border-b border-dashed border-slate-700/70 mt-4" />
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full h-[120px] block touch-none cursor-crosshair"
        />
      </div>
    </div>
  );
};

/**
 * Converts a light-stroke transparent PNG signature into dark-navy ink
 * for white-paper PDF receipts.
 */
export const convertSignatureForWhitePaperPdf = (dataUrl: string): Promise<string> => {
  return new Promise((resolve) => {
    if (!dataUrl || typeof document === 'undefined') {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 400;
        const h = img.naturalHeight || img.height || 120;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 10) {
            data[i] = 15; // #0f172a dark slate ink
            data[i + 1] = 23;
            data[i + 2] = 42;
          }
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
};
