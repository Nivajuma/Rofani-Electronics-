import { useCallback, useEffect, useRef, useState } from 'react';

export type ExportShareActionType = 'pdf' | 'excel' | 'share' | (string & {});

export interface RunLockedActionOptions {
  /**
   * Milliseconds to yield before executing synchronous export work so React can paint
   * the `↓` progress indicator first. Defaults to 32ms for downloads/PDFs and 0ms for share
   * (preserving synchronous browser user-activation for navigator.share / window.open).
   */
  deferMs?: number;
  /**
   * Minimum milliseconds to keep the `↓` indicator and lock active so rapid double-taps
   * cannot fire duplicate downloads or share dialogs. Defaults to 550ms.
   */
  minHoldMs?: number;
}

/**
 * Shared lock & visual progress state hook for PDF, Excel/CSV, and Share buttons.
 * Ensures:
 * 1. Synchronous re-entry blocking via `lockRef` so rapid double-taps never fire duplicates.
 * 2. Consistent active action key so buttons display `↓ PDF...`, `↓ Excel...`, `↓ Sharing...`.
 * 3. Safe cleanup if the component/modal unmounts mid-action.
 */
export function useExportShareLock(defaultMinHoldMs = 550) {
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const lockRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isActionActive = useCallback(
    (key: string) => activeAction === key,
    [activeAction]
  );

  const runLockedAction = useCallback(
    async <T = void>(
      key: string,
      fn: () => Promise<T> | T,
      options?: RunLockedActionOptions
    ): Promise<T | undefined> => {
      if (lockRef.current) {
        return undefined;
      }

      lockRef.current = key;
      setActiveAction(key);
      const startedAt = Date.now();
      const deferMs = options?.deferMs ?? (key === 'share' || key.startsWith('share') ? 0 : 32);
      const minHoldMs = options?.minHoldMs ?? defaultMinHoldMs;

      try {
        if (deferMs > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, deferMs));
        }
        return await fn();
      } finally {
        const elapsed = Date.now() - startedAt;
        const remaining = minHoldMs - elapsed;
        if (remaining > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, remaining));
        }
        lockRef.current = null;
        if (isMountedRef.current) {
          setActiveAction(null);
        }
      }
    },
    [defaultMinHoldMs]
  );

  return {
    activeAction,
    isBusy: activeAction !== null,
    isActionActive,
    runLockedAction,
  };
}

/**
 * Safely triggers a CSV/text file download and cleans up the object URL.
 */
export function downloadBlobFile(content: string | Blob, filename: string, mimeType = 'text/csv;charset=utf-8;') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Shared native Web Share API + safe WhatsApp fallback helper.
 */
export async function triggerNativeOrWhatsAppShare(params: {
  title: string;
  text: string;
  url?: string;
}): Promise<'native' | 'whatsapp' | 'cancelled'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: params.title,
        text: params.text,
        ...(params.url ? { url: params.url } : {}),
      });
      return 'native';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to WhatsApp link if Web Share fails
    }
  }

  const link = document.createElement('a');
  link.href = `https://wa.me/?text=${encodeURIComponent(params.text)}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return 'whatsapp';
}
