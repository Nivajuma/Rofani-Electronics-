import { safeSetRawItem } from './safeStorage';

const DEVICE_ID_STORAGE_KEY = 'rofani_pos_device_id_v1';

let cachedDeviceId: string | null = null;

/**
 * Returns a stable, non-PII identifier for this browser/terminal instance
 * used to tag append-only stock audit log entries (including offline queues).
 */
export function getOrCreateDeviceId(): string {
  if (cachedDeviceId) return cachedDeviceId;

  try {
    const existing = (
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(DEVICE_ID_STORAGE_KEY) || ''
        : ''
    ).trim();
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      cachedDeviceId = existing;
      return existing;
    }
  } catch {
    // ignore storage read error
  }

  let randomSuffix = '';
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      randomSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    }
  } catch {
    // fallback below
  }
  if (!randomSuffix) {
    randomSuffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  const nextId = `dev-${randomSuffix}`;
  cachedDeviceId = nextId;
  try {
    safeSetRawItem(DEVICE_ID_STORAGE_KEY, nextId);
  } catch {
    // ignore storage write error
  }
  return nextId;
}
