// Temporary dev-only Firestore read counter (strictly no-op in production builds).
// Inspect in DevTools Console via:
//   window.__ROFANI_READ_STATS__.print()
//   window.__ROFANI_READ_STATS__.get()
//   window.__ROFANI_READ_STATS__.reset()

export interface CollectionReadStat {
  serverCalls: number;
  docsRead: number;
  cacheHits: number;
  deltaQueries: number;
  nonDeltaQueries: number;
  snapshotEvents: number;
  lastSource: string;
  lastAt: string;
}

const isDev = Boolean(import.meta.env?.DEV);

const statsByCollection = new Map<string, CollectionReadStat>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let sessionStartIso = new Date().toISOString();

function normalizeCollectionBucket(pathOrName: string): string {
  const clean = String(pathOrName || 'unknown').trim().replace(/^\/+|\/+$/g, '');
  if (!clean) return 'unknown';
  const segments = clean.split('/').filter(Boolean);
  // e.g. "stores/{storeId}/products" -> "products"
  if (segments[0] === 'stores' && segments.length >= 3) {
    return segments[2];
  }
  if (segments[0] === 'stores' && segments.length <= 2) {
    return 'stores';
  }
  return segments[segments.length - 1] || clean;
}

function getOrCreateBucket(bucket: string): CollectionReadStat {
  let stat = statsByCollection.get(bucket);
  if (!stat) {
    stat = {
      serverCalls: 0,
      docsRead: 0,
      cacheHits: 0,
      deltaQueries: 0,
      nonDeltaQueries: 0,
      snapshotEvents: 0,
      lastSource: '',
      lastAt: '',
    };
    statsByCollection.set(bucket, stat);
  }
  return stat;
}

function scheduleDevSummaryLog(): void {
  if (!isDev || typeof console === 'undefined') return;
  if (flushTimer) {
    clearTimeout(flushTimer);
  }
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const rows = getDevFirestoreReadSnapshot();
    const totalDocs = Object.values(rows).reduce((sum, r) => sum + r.docsRead, 0);
    const totalCalls = Object.values(rows).reduce((sum, r) => sum + r.serverCalls, 0);
    const totalCacheHits = Object.values(rows).reduce((sum, r) => sum + r.cacheHits, 0);
    if (totalCalls === 0 && totalCacheHits === 0) return;
    console.groupCollapsed(
      `[DEV Firestore Reads] ${totalDocs} doc(s) read across ${totalCalls} server call(s), ${totalCacheHits} cache hit(s)`
    );
    if (typeof console.table === 'function') {
      console.table(rows);
    } else {
      console.info(rows);
    }
    console.groupEnd();
  }, 800);
}

export function recordDevFirestoreRead(params: {
  collection: string;
  docsCount: number;
  source: string;
  mode: 'delta' | 'bounded' | 'full' | 'cache' | 'snapshot' | 'rest';
}): void {
  if (!isDev) return;
  const bucket = normalizeCollectionBucket(params.collection);
  const stat = getOrCreateBucket(bucket);
  stat.lastSource = params.source;
  stat.lastAt = new Date().toISOString();

  if (params.mode === 'cache') {
    stat.cacheHits += 1;
    scheduleDevSummaryLog();
    return;
  }

  if (params.mode === 'snapshot') {
    stat.snapshotEvents += 1;
    stat.serverCalls += 1;
    stat.docsRead += Math.max(0, Number(params.docsCount) || 0);
    scheduleDevSummaryLog();
    return;
  }

  stat.serverCalls += 1;
  stat.docsRead += Math.max(0, Number(params.docsCount) || 0);
  if (params.mode === 'delta') {
    stat.deltaQueries += 1;
  } else {
    stat.nonDeltaQueries += 1;
  }
  scheduleDevSummaryLog();
}

export function getDevFirestoreReadSnapshot(): Record<string, CollectionReadStat> {
  const out: Record<string, CollectionReadStat> = {};
  for (const [key, val] of statsByCollection.entries()) {
    out[key] = { ...val };
  }
  return out;
}

export function resetDevFirestoreReadStats(): void {
  statsByCollection.clear();
  sessionStartIso = new Date().toISOString();
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (isDev && typeof console !== 'undefined') {
    console.info('[DEV Firestore Reads] Counters reset.');
  }
}

export function printDevFirestoreReadStats(): void {
  if (!isDev || typeof console === 'undefined') return;
  const rows = getDevFirestoreReadSnapshot();
  const totalDocs = Object.values(rows).reduce((sum, r) => sum + r.docsRead, 0);
  console.info(`[DEV Firestore Reads] Since ${sessionStartIso} — Total docs read: ${totalDocs}`);
  if (typeof console.table === 'function') {
    console.table(rows);
  } else {
    console.info(rows);
  }
}

if (isDev && typeof window !== 'undefined') {
  (window as any).__ROFANI_READ_STATS__ = {
    get: getDevFirestoreReadSnapshot,
    reset: resetDevFirestoreReadStats,
    print: printDevFirestoreReadStats,
    get since() {
      return sessionStartIso;
    },
  };
}
