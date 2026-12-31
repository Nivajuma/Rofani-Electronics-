/**
 * East Africa Time (Africa/Nairobi, UTC+3 — Kenya observes no DST).
 * Using a fixed UTC+3 offset ensures worker tablets and admin phones always compute
 * the exact same YYYY-MM-DD key for Today/Yesterday regardless of device timezone.
 */
export const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

function toEatShiftedDate(input: Date | number | string = new Date()): Date | null {
  const dt = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(dt.getTime())) return null;
  return new Date(dt.getTime() + EAT_OFFSET_MS);
}

export function getEatDateString(input: Date | number | string = new Date()): string {
  const shifted = toEatShiftedDate(input) || new Date(Date.now() + EAT_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayEatDateString(from: Date = new Date()): string {
  const shifted = toEatShiftedDate(from) || new Date(Date.now() + EAT_OFFSET_MS);
  const prev = new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - 1)
  );
  const year = prev.getUTCFullYear();
  const month = String(prev.getUTCMonth() + 1).padStart(2, '0');
  const day = String(prev.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns exact UTC ISO start/end boundaries for an EAT calendar day (YYYY-MM-DD).
 * Example: '2026-12-31' -> 2026-12-30T21:00:00.000Z .. 2026-12-31T20:59:59.999Z.
 */
export function getEatDayBoundsIso(ymd: string): { startIso: string; endIso: string } | null {
  if (!ymd || typeof ymd !== 'string') return null;
  const trimmed = ymd.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  if (!y || !m || !d) return null;
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - EAT_OFFSET_MS;
  const endUtcMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999) - EAT_OFFSET_MS;
  const startDt = new Date(startUtcMs);
  const endDt = new Date(endUtcMs);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) return null;
  return {
    startIso: startDt.toISOString(),
    endIso: endDt.toISOString(),
  };
}

export function getLocalDateString(d: Date = new Date()): string {
  return getEatDateString(d);
}

export function getYesterdayLocalDateString(from: Date = new Date()): string {
  return getYesterdayEatDateString(from);
}

export function parseLocalYmd(ymd?: string | null): Date | null {
  if (!ymd || typeof ymd !== 'string') return null;
  const trimmed = ymd.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatLocalYmd(
  ymdOrIso: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }
): string {
  const local = parseLocalYmd(ymdOrIso);
  if (local) {
    return local.toLocaleDateString(undefined, options);
  }
  const dt = new Date(ymdOrIso);
  if (Number.isNaN(dt.getTime())) return ymdOrIso;
  return dt.toLocaleDateString(undefined, options);
}

export function getTransactionLocalDateKey(tx: {
  saleDate?: string;
  date?: string;
  timestamp?: number;
}): string {
  if (tx.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(tx.saleDate.trim())) {
    return tx.saleDate.trim();
  }
  const raw = tx.date || tx.timestamp;
  if (!raw) return '';
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return typeof raw === 'string' ? raw.slice(0, 10) : '';
  }
  return getEatDateString(d);
}

export function formatTransactionDateDisplay(
  tx: { saleDate?: string; date?: string; timestamp?: number },
  includeTime: boolean
): string {
  const localDate = tx.saleDate ? parseLocalYmd(tx.saleDate) : null;
  const rawDate = tx.date ? new Date(tx.date) : tx.timestamp ? new Date(tx.timestamp) : null;
  const hasValidRaw = Boolean(rawDate && !Number.isNaN(rawDate.getTime()));

  if (localDate) {
    if (!includeTime) {
      return localDate.toLocaleDateString();
    }
    const timeSource = hasValidRaw ? rawDate! : new Date();
    const combined = new Date(
      localDate.getFullYear(),
      localDate.getMonth(),
      localDate.getDate(),
      timeSource.getHours(),
      timeSource.getMinutes(),
      timeSource.getSeconds()
    );
    return combined.toLocaleString();
  }

  if (hasValidRaw) {
    return includeTime ? rawDate!.toLocaleString() : rawDate!.toLocaleDateString();
  }
  return tx.saleDate || tx.date || '';
}
