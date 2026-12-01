export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayLocalDateString(from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1);
  return getLocalDateString(d);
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
  return getLocalDateString(d);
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
