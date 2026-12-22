import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  memoryLocalCache,
  enableNetwork,
  disableNetwork,
  doc,
  getDoc,
  getDocFromServer,
  setLogLevel,
  Firestore
} from 'firebase/firestore';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  getRedirectResult,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getStorage,
  ref as storageRef,
  uploadString,
  getDownloadURL,
  FirebaseStorage,
} from 'firebase/storage';
import rawConfig from '../../firebase-applet-config.json';
import { getMappedStoreIdForUid, GOOGLE_REDIRECT_PENDING_KEY } from '../utils/tenantScope';
import { getStaffPinSession } from '../utils/staffInvite';

export const MANAGED_FIREBASE_PROJECT_ID = 'gen-lang-client-0043475796';
export const MANAGED_FIRESTORE_DATABASE_ID =
  'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014';

// Always use the provisioned AI Studio managed Firebase project & named Firestore database
// (ignoring stale legacy VITE_FIREBASE_* env overrides if they target a different project or (default)).
const env = (import.meta as any)?.env || {};
const hasMatchingEnvProject =
  !env.VITE_FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID === MANAGED_FIREBASE_PROJECT_ID;

export const firebaseConfig = {
  apiKey: (hasMatchingEnvProject && (env.VITE_FIREBASE_API_KEY as string)) || rawConfig.apiKey,
  authDomain: (hasMatchingEnvProject && (env.VITE_FIREBASE_AUTH_DOMAIN as string)) || rawConfig.authDomain,
  projectId: MANAGED_FIREBASE_PROJECT_ID,
  storageBucket: (hasMatchingEnvProject && (env.VITE_FIREBASE_STORAGE_BUCKET as string)) || rawConfig.storageBucket,
  messagingSenderId: (hasMatchingEnvProject && (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string)) || rawConfig.messagingSenderId,
  appId: (hasMatchingEnvProject && (env.VITE_FIREBASE_APP_ID as string)) || rawConfig.appId,
  firestoreDatabaseId: MANAGED_FIRESTORE_DATABASE_ID,
  measurementId: rawConfig.measurementId || '',
};

// Silence Firestore internal network retry / backend timeout logs in restricted sandbox environments
try {
  setLogLevel('silent');
} catch {
  // Ignore in environments where setLogLevel is unavailable
}

// Initialize Firebase App instance safely
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Cloud Firestore locked directly to the AI Studio managed named database
// ("ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014") with persistent IndexedDB cache.
export const db: Firestore = (() => {
  try {
    return initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014'
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          ignoreUndefinedProperties: true,
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentSingleTabManager({}),
          }),
        },
        'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014'
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          {
            ignoreUndefinedProperties: true,
            experimentalAutoDetectLongPolling: true,
            localCache: memoryLocalCache(),
          },
          'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014'
        );
      } catch {
        return getFirestore(app, 'ai-studio-retailstockmanag-35779e9e-08d0-4311-8158-8be055847014');
      }
    }
  }
})();

let hadOfflineTransition = false;
let isFirestorePausedByVisibility = false;
if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => {
    hadOfflineTransition = true;
  });
}

// Immediately pause Firestore network sockets/channels when the phone is locked or tab is hidden
export async function pauseFirestoreNetwork(): Promise<void> {
  isFirestorePausedByVisibility = true;
  try {
    await disableNetwork(db);
  } catch {
    // Ignore disableNetwork failures in restricted environments
  }
}

// Re-enable Firestore network only when the page is visible, online, and under quota
export async function resumeFirestoreNetwork(): Promise<boolean> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    hadOfflineTransition = true;
    return false;
  }
  if (getIsQuotaExceeded()) {
    return false;
  }
  if (!isFirestorePausedByVisibility && !hadOfflineTransition) {
    return true;
  }
  try {
    await enableNetwork(db);
    isFirestorePausedByVisibility = false;
    hadOfflineTransition = false;
    return true;
  } catch {
    return false;
  }
}

// Safely re-enable Firestore network stream only after an actual offline transition or visibility pause
export async function refreshFirestoreConnection(): Promise<boolean> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    hadOfflineTransition = true;
    return false;
  }
  if (!hadOfflineTransition && !isFirestorePausedByVisibility) {
    return true;
  }
  try {
    await enableNetwork(db);
    hadOfflineTransition = false;
    isFirestorePausedByVisibility = false;
    return true;
  } catch {
    return false;
  }
}

// Initialize Firebase Auth
export const auth: Auth = getAuth(app);

// Safely initialize Firebase Storage when storageBucket is configured
export const storage: FirebaseStorage | null = (() => {
  try {
    return firebaseConfig.storageBucket ? getStorage(app) : null;
  } catch {
    return null;
  }
})();

let _storageUnavailableUntil = 0;

/**
 * Uploads a compressed product JPEG data URL to Firebase Storage under
 * `stores/{storeId}/products/{productId}.jpg` and returns its permanent download URL.
 * Returns null cleanly if Storage is unavailable, unconfigured, offline, or unauthorized
 * so callers can fall back seamlessly to the tiny (< 80 KB) compressed base64 data URL.
 */
export async function uploadProductImageToStorage(
  storeId: string,
  productId: string,
  dataUrl: string
): Promise<string | null> {
  if (!storage) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (Date.now() < _storageUnavailableUntil) return null;

  const cleanStoreId = String(storeId || '').trim().replace(/[\/#?\[\]]+/g, '_');
  const cleanProductId = String(productId || '').trim().replace(/[\/#?\[\]]+/g, '_');
  const trimmed = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!cleanStoreId || !cleanProductId || !trimmed.startsWith('data:image/')) {
    return null;
  }

  try {
    const objectRef = storageRef(storage, `stores/${cleanStoreId}/products/${cleanProductId}.jpg`);
    const contentTypeMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
    const contentType = contentTypeMatch ? contentTypeMatch[1] : 'image/jpeg';

    const uploadPromise = (async () => {
      await uploadString(objectRef, trimmed, 'data_url', {
        contentType,
        cacheControl: 'public,max-age=31536000,immutable',
      });
      return getDownloadURL(objectRef);
    })();

    const timeoutPromise = new Promise<null>((_, reject) =>
      setTimeout(() => reject(new Error('storage-upload-timeout')), 6000)
    );

    const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
    if (typeof downloadUrl === 'string' && downloadUrl.startsWith('https://')) {
      return downloadUrl;
    }
    return null;
  } catch (err: any) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    if (
      code.includes('unauthorized') ||
      code.includes('bucket-not-found') ||
      code.includes('no-default-bucket') ||
      code.includes('unauthenticated') ||
      code.includes('project-not-found') ||
      msg.includes('storage-upload-timeout') ||
      msg.includes('cors') ||
      msg.includes('403') ||
      msg.includes('404')
    ) {
      // Back off for 5 minutes so subsequent saves fall back instantaneously to base64
      _storageUnavailableUntil = Date.now() + 5 * 60 * 1000;
    }
    return null;
  }
}

export const OWNER_CLOUD_EMAIL = 'nivajuma@gmail.com';
export const SUPER_ADMIN_EMAILS = ['nivajuma@gmail.com', 'rofanipos@gmail.com'];
export const OWNER_PRIMARY_STORE_ID = 'rofani-pos';

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isOwnerCloudUser(user: FirebaseUser | null | undefined): boolean {
  return Boolean(
    user &&
    user.emailVerified &&
    isSuperAdminEmail(user.email)
  );
}

export function isAuthorizedCloudUser(user: FirebaseUser | null | undefined): boolean {
  return Boolean(user && user.emailVerified);
}

export function isPinAnonymousCloudUser(user: FirebaseUser | null | undefined): boolean {
  return Boolean(user && user.isAnonymous && getStaffPinSession()?.storeId);
}

export function isCloudSessionAuthenticated(user: FirebaseUser | null | undefined): boolean {
  return Boolean(user && (user.emailVerified || isPinAnonymousCloudUser(user)));
}

export interface AnonymousWorkerAuthResult {
  user: FirebaseUser | null;
  errorCode?: string;
  errorMessage?: string;
}

export async function ensureAnonymousWorkerCloudAuth(): Promise<AnonymousWorkerAuthResult> {
  if (auth.currentUser) {
    return { user: auth.currentUser };
  }
  try {
    const cred = await signInAnonymously(auth);
    return { user: cred.user };
  } catch (err: any) {
    const code = String(err?.code || '');
    const lower = `${code} ${String(err?.message || '')}`.toLowerCase();
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      lower.includes('operation-not-allowed') ||
      lower.includes('admin-restricted-operation')
    ) {
      return {
        user: null,
        errorCode: code || 'auth/operation-not-allowed',
        errorMessage:
          'Anonymous sign-in is disabled in Firebase Console. Enable Authentication -> Sign-in method -> Anonymous so PIN workers can sync to Cloud Firestore.',
      };
    }
    return {
      user: null,
      errorCode: code || 'auth/anonymous-failed',
      errorMessage: err?.message || 'Could not establish Firebase Anonymous session for PIN login.',
    };
  }
}

export function getStoreIdForUser(user: FirebaseUser | null | undefined): string | null {
  if (!user || !user.emailVerified) return null;
  if (isOwnerCloudUser(user)) {
    return user.uid;
  }
  return getMappedStoreIdForUid(user.uid);
}

export function getFirebaseAuthConsoleUrl(): string {
  return `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
}

export function setGoogleRedirectPending(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, '1');
    }
  } catch {}
}

export function clearGoogleRedirectPending(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
    }
  } catch {}
}

export function isGoogleRedirectPending(): boolean {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY) === '1';
    }
  } catch {}
  return false;
}

export function normalizeFirebaseAuthError(err: any): any {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'vercel.app';
  const code = String(err?.code || '');
  const msg = String(err?.message || '');

  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const customErr: any = new Error(
      `Domain '${host}' is not authorized in Firebase Authentication. Add '${host}' in Firebase Console -> Authentication -> Settings -> Authorized domains.`
    );
    customErr.code = 'auth/unauthorized-domain';
    customErr.isUnauthorizedDomain = true;
    customErr.hostname = host;
    customErr.consoleUrl = getFirebaseAuthConsoleUrl();
    return customErr;
  }

  if (code === 'auth/account-exists-with-different-credential') {
    const emailHint = err?.customData?.email ? ` (${err.customData.email})` : '';
    const customErr: any = new Error(
      `An account already exists with this email${emailHint} using a different sign-in method (such as Email & Password). Sign in with that method first instead of Google.`
    );
    customErr.code = code;
    return customErr;
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    const popupErr: any = new Error(
      'Browser popup sign-in was blocked. Falling back to redirect sign-in...'
    );
    popupErr.code = code;
    popupErr.isPopupBlocked = true;
    popupErr.shouldAutoRedirect = true;
    return popupErr;
  }

  if (code === 'auth/cancelled-popup-request') {
    const popupErr: any = new Error(
      'Previous sign-in popup was replaced or interrupted. Please tap Continue with Google once.'
    );
    popupErr.code = code;
    popupErr.isPopupBlocked = true;
    return popupErr;
  }

  if (code === 'auth/popup-closed-by-user') {
    const popupErr: any = new Error(
      'Sign-in window was closed before finishing. Tap Continue with Google to try again.'
    );
    popupErr.code = code;
    return popupErr;
  }

  if (code === 'auth/network-request-failed') {
    const netErr: any = new Error(
      'Network error during Google sign-in. Check your internet connection and try again.'
    );
    netErr.code = code;
    return netErr;
  }

  if (code === 'auth/operation-not-allowed') {
    const opErr: any = new Error(
      'Google Sign-In is not enabled in Firebase Console -> Authentication -> Sign-in method.'
    );
    opErr.code = code;
    return opErr;
  }

  return err;
}

export async function signInWithGoogleForCloud(): Promise<FirebaseUser> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    clearGoogleRedirectPending();
    return result.user;
  } catch (err: any) {
    throw normalizeFirebaseAuthError(err);
  }
}

export async function signInWithGoogleRedirectForCloud(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  setGoogleRedirectPending();
  try {
    await signInWithRedirect(auth, provider);
  } catch (err: any) {
    clearGoogleRedirectPending();
    throw normalizeFirebaseAuthError(err);
  }
}

export async function completeGoogleRedirectSignIn(): Promise<FirebaseUser | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user || null;
  } catch (err: any) {
    const normalized = normalizeFirebaseAuthError(err);
    console.warn('Google redirect sign-in check notice:', normalized?.message || normalized);
    throw normalized;
  } finally {
    clearGoogleRedirectPending();
  }
}

export async function signOutFromCloud(): Promise<void> {
  clearGoogleRedirectPending();
  await signOut(auth);
}

export async function signUpWorkerWithEmailPassword(
  email: string,
  password: string
): Promise<FirebaseUser> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email can be resent manually if blocked momentarily
    }
    return cred.user;
  } catch (err: any) {
    const code = String(err?.code || '');
    if (code === 'auth/email-already-in-use') {
      throw new Error('This email already has an account. Switch to "Sign In" above and enter your password.');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password login is not enabled yet. In Firebase Console go to Authentication -> Sign-in method -> Email/Password and turn it ON.'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('Please choose a stronger password (at least 6 characters).');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    }
    throw new Error(err?.message || 'Could not create worker account.');
  }
}

export async function signInWorkerWithEmailPassword(
  email: string,
  password: string
): Promise<FirebaseUser> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return cred.user;
  } catch (err: any) {
    const code = String(err?.code || '');
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email/Password login is not enabled yet. In Firebase Console go to Authentication -> Sign-in method -> Email/Password and turn it ON.'
      );
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      throw new Error('Email or password is incorrect. Tap "Forgot Password?" to reset it.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Too many failed attempts. Wait a minute and try again.');
    }
    throw new Error(err?.message || 'Could not sign in.');
  }
}

export async function sendWorkerVerificationEmail(user?: FirebaseUser | null): Promise<void> {
  const target = user || auth.currentUser;
  if (!target) {
    throw new Error('Please sign in first.');
  }
  await sendEmailVerification(target);
}

export async function reloadCurrentAuthUser(): Promise<FirebaseUser | null> {
  const target = auth.currentUser;
  if (!target) return null;
  await target.reload();
  const refreshed = auth.currentUser;
  if (refreshed && refreshed.emailVerified) {
    try {
      await refreshed.getIdToken(true);
    } catch {
      // Token will refresh automatically on next Firestore call if momentarily offline
    }
  }
  return refreshed;
}

export async function sendWorkerPasswordResetEmail(email: string): Promise<void> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter your email address first so we can send a reset link.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

const CONNECTION_CHECK_TTL_MS = 30 * 60 * 1000;
const SESSION_CONN_CHECK_KEY = 'rofani_firestore_conn_verified_v1';
let lastConnectionVerifiedAt = 0;
let lastConnectionVerifiedUid = '';

function hydrateSessionConnectionCheck(): void {
  if (lastConnectionVerifiedAt > 0 || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CONN_CHECK_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.uid && Number.isFinite(parsed?.ts)) {
      lastConnectionVerifiedUid = String(parsed.uid);
      lastConnectionVerifiedAt = Number(parsed.ts);
    }
  } catch {}
}

export function markFirestoreConnectionVerified(uid?: string | null): void {
  const targetUid = uid || auth.currentUser?.uid || '';
  if (!targetUid) return;
  lastConnectionVerifiedAt = Date.now();
  lastConnectionVerifiedUid = targetUid;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        SESSION_CONN_CHECK_KEY,
        JSON.stringify({ uid: targetUid, ts: lastConnectionVerifiedAt })
      );
    }
  } catch {}
}

export function isFirestoreConnectionRecentlyVerified(uid?: string | null): boolean {
  hydrateSessionConnectionCheck();
  const targetUid = uid || auth.currentUser?.uid || '';
  if (!targetUid) return false;
  return (
    lastConnectionVerifiedUid === targetUid &&
    Date.now() - lastConnectionVerifiedAt < CONNECTION_CHECK_TTL_MS
  );
}

// Connection test helper: verifies live Firestore connectivity against the server within 4s
// with HTTPS REST fallback when WebChannel is slow or blocked in iframe/mobile proxies.
// Respects quota lockout and caches positive checks for 15 minutes to save reads.
export async function testFirestoreConnection(force: boolean = false): Promise<boolean> {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }

  if (
    !firebaseConfig?.projectId ||
    !firebaseConfig?.apiKey ||
    !firebaseConfig?.firestoreDatabaseId
  ) {
    console.error('Please check your Firebase configuration.');
    return false;
  }

  if (getIsQuotaExceeded()) {
    return false;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  if (!isCloudSessionAuthenticated(auth.currentUser)) {
    return false;
  }

  const uid = auth.currentUser!.uid;
  if (!force && isFirestoreConnectionRecentlyVerified(uid)) {
    return true;
  }

  const storeId = getStoreIdForUser(auth.currentUser) || getStaffPinSession()?.storeId || uid;
  try {
    const fetchDoc = getDocFromServer(doc(db, 'stores', storeId));
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Connection check timeout')), 4000)
    );
    await Promise.race([fetchDoc, timeout]);
    markFirestoreConnectionVerified(uid);
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markQuotaExceeded();
      return false;
    }
    // Fallback to direct Firestore HTTPS REST read so proxy/WebChannel delays never emit false config errors
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId);
        const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${dbId}/documents/stores/${encodeURIComponent(storeId)}?key=${encodeURIComponent(
          firebaseConfig.apiKey
        )}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res = await fetch(endpoint, {
            method: 'GET',
            headers: { Authorization: `Bearer ${idToken}` },
            signal: controller.signal,
          });
          if (res.status === 429) {
            markQuotaExceeded();
            return false;
          }
          if (!res.ok) {
            try {
              const bodyText = await res.text();
              if (isQuotaExceededError(bodyText)) {
                markQuotaExceeded();
                return false;
              }
            } catch {}
          }
          if (res.ok || res.status === 404) {
            lastConnectionVerifiedAt = Date.now();
            lastConnectionVerifiedUid = uid;
            return true;
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Transient offline / sandbox network restriction; handled silently below
    }

    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firestore] Client offline or WebChannel unavailable; continuing in offline-safe mode.');
    }
    return false;
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const anyErr = error as any;
  const code = typeof anyErr?.code === 'string' ? anyErr.code.toLowerCase() : '';
  const status = Number(anyErr?.status || anyErr?.httpStatus || 0);
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (
    msg.includes('localstorage') ||
    msg.includes("on 'storage'") ||
    msg.includes("execute 'setitem'") ||
    msg.includes('exceeded the quota') ||
    msg.includes('firestore_sequence_number_')
  ) {
    return false;
  }
  if (code === 'resource-exhausted' || code === 'resource_exhausted' || status === 429) {
    return true;
  }
  return (
    msg.includes('resource-exhausted') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily read units') ||
    msg.includes('too many requests') ||
    msg.includes('(429)') ||
    msg.includes('status 429')
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export const FIREBASE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
export const CLOUD_QUOTA_CHANGED_EVENT = 'rofani:cloud-quota-changed';
const QUOTA_LOCK_STORAGE_KEY = 'rofani_firestore_quota_lock_v1';
export const QUOTA_LOCK_TTL_MS = 20 * 60 * 1000; // Auto-expire & re-test after 20 minutes

export interface QuotaLockInfo {
  isLocked: boolean;
  quotaLockedAt: number | null;
  utcDate: string | null;
  pacificDate: string | null;
  ageMs: number;
  isExpired: boolean;
  needsResetProbe: boolean;
}

function getCurrentUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentPacificDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return getCurrentUtcDateKey();
  }
}

let hadExpiredQuotaLockToProbe = false;

function isParsedQuotaLockExpired(parsed: any): boolean {
  if (!parsed || typeof parsed !== 'object') return true;
  const lockedAt = Number(parsed.quotaLockedAt ?? parsed.reachedAt ?? 0);
  if (!Number.isFinite(lockedAt) || lockedAt <= 0) return true;
  const utcDate = typeof parsed.utcDate === 'string' ? parsed.utcDate : '';
  const pacificDate = typeof parsed.pacificDate === 'string' ? parsed.pacificDate : '';
  if (utcDate && utcDate !== getCurrentUtcDateKey()) return true;
  if (pacificDate && pacificDate !== getCurrentPacificDateKey()) return true;
  if (Date.now() - lockedAt >= QUOTA_LOCK_TTL_MS) return true;
  return false;
}

function readPersistedQuotaLock(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(QUOTA_LOCK_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (isParsedQuotaLockExpired(parsed)) {
      // Stale lock (older than 20 min, missing timestamp, or new UTC/Pacific day) -> auto clear & flag 1-doc probe
      window.localStorage.removeItem(QUOTA_LOCK_STORAGE_KEY);
      hadExpiredQuotaLockToProbe = true;
      return false;
    }
    return true;
  } catch {
    try {
      window.localStorage.removeItem(QUOTA_LOCK_STORAGE_KEY);
    } catch {}
    return false;
  }
}

let isQuotaExceededFlag = readPersistedQuotaLock();
let hasLoggedQuotaNotice = false;
let activeQuotaProbePromise: Promise<{
  cleared: boolean;
  stillQuotaExceeded: boolean;
  offline?: boolean;
  error?: string;
}> | null = null;

export function getQuotaLockInfo(): QuotaLockInfo {
  const now = Date.now();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(QUOTA_LOCK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const lockedAt = Number(parsed?.quotaLockedAt ?? parsed?.reachedAt ?? 0) || null;
        const expired = isParsedQuotaLockExpired(parsed);
        return {
          isLocked: !expired,
          quotaLockedAt: lockedAt,
          utcDate: typeof parsed?.utcDate === 'string' ? parsed.utcDate : null,
          pacificDate: typeof parsed?.pacificDate === 'string' ? parsed.pacificDate : null,
          ageMs: lockedAt ? Math.max(0, now - lockedAt) : Number.POSITIVE_INFINITY,
          isExpired: expired,
          needsResetProbe: expired || hadExpiredQuotaLockToProbe,
        };
      }
    } catch {}
  }
  return {
    isLocked: isQuotaExceededFlag,
    quotaLockedAt: null,
    utcDate: null,
    pacificDate: null,
    ageMs: 0,
    isExpired: false,
    needsResetProbe: hadExpiredQuotaLockToProbe,
  };
}

export function needsQuotaResetProbe(): boolean {
  return hadExpiredQuotaLockToProbe || (isQuotaExceededFlag && getQuotaLockInfo().isExpired);
}

export function markQuotaExceeded(): void {
  const wasExceeded = isQuotaExceededFlag;
  const now = Date.now();
  isQuotaExceededFlag = true;
  hadExpiredQuotaLockToProbe = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        QUOTA_LOCK_STORAGE_KEY,
        JSON.stringify({
          quotaLockedAt: now,
          reachedAt: now,
          utcDate: getCurrentUtcDateKey(),
          pacificDate: getCurrentPacificDateKey(),
        })
      );
    }
  } catch {}
  if (!wasExceeded && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CLOUD_QUOTA_CHANGED_EVENT, { detail: { quotaExceeded: true } })
    );
  }
}

export function clearQuotaExceeded(): void {
  const wasExceeded = isQuotaExceededFlag;
  isQuotaExceededFlag = false;
  hasLoggedQuotaNotice = false;
  hadExpiredQuotaLockToProbe = false;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(QUOTA_LOCK_STORAGE_KEY);
    }
  } catch {}
  if (wasExceeded && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CLOUD_QUOTA_CHANGED_EVENT, { detail: { quotaExceeded: false } })
    );
  }
}

export function getIsQuotaExceeded(): boolean {
  if (isQuotaExceededFlag) {
    // Re-validate TTL (20 min) and UTC/Pacific day in case app stayed open across a reset
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(QUOTA_LOCK_STORAGE_KEY);
        if (!raw) {
          clearQuotaExceeded();
          return false;
        }
        const parsed = JSON.parse(raw);
        if (isParsedQuotaLockExpired(parsed)) {
          hadExpiredQuotaLockToProbe = true;
          clearQuotaExceeded();
          hadExpiredQuotaLockToProbe = true;
          return false;
        }
      } catch {
        clearQuotaExceeded();
        return false;
      }
    }
    return true;
  }
  const persisted = readPersistedQuotaLock();
  if (persisted) {
    isQuotaExceededFlag = true;
  }
  return isQuotaExceededFlag;
}

/**
 * Clears a stale/forced quota lock and performs EXACTLY 1 lightweight Firestore document read
 * (`stores/{storeId}`) to verify whether daily quota has reset.
 * Never touches IndexedDB, local caches, or pending offline sync queues.
 */
export async function verifyAndClearQuotaLock(options?: {
  force?: boolean;
  storeId?: string;
}): Promise<{
  cleared: boolean;
  stillQuotaExceeded: boolean;
  offline?: boolean;
  error?: string;
}> {
  if (activeQuotaProbePromise) {
    return activeQuotaProbePromise;
  }

  const runProbe = async (): Promise<{
    cleared: boolean;
    stillQuotaExceeded: boolean;
    offline?: boolean;
    error?: string;
  }> => {
    const force = Boolean(options?.force);
    const info = getQuotaLockInfo();

    if (!force && info.isLocked && !info.isExpired) {
      return { cleared: false, stillQuotaExceeded: true };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (force) {
        return {
          cleared: false,
          stillQuotaExceeded: getIsQuotaExceeded(),
          offline: true,
          error: 'Device is offline. Connect to Wi-Fi or mobile data and retry.',
        };
      }
      return { cleared: false, stillQuotaExceeded: getIsQuotaExceeded(), offline: true };
    }

    // Clear stale local lock before probing so resumeFirestoreNetwork & the single read can run
    clearQuotaExceeded();

    if (!isCloudSessionAuthenticated(auth.currentUser)) {
      return {
        cleared: false,
        stillQuotaExceeded: false,
        error: 'Sign in with Google or Staff PIN to verify cloud connectivity.',
      };
    }

    const uid = auth.currentUser!.uid;
    const storeId =
      (options?.storeId || '').trim() ||
      getStoreIdForUser(auth.currentUser) ||
      getStaffPinSession()?.storeId ||
      uid;

    await resumeFirestoreNetwork();

    try {
      const fetchDoc = getDocFromServer(doc(db, 'stores', storeId));
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Quota probe timeout')), 4500)
      );
      await Promise.race([fetchDoc, timeout]);
      markFirestoreConnectionVerified(uid);
      return { cleared: true, stillQuotaExceeded: false };
    } catch (sdkErr: any) {
      if (isQuotaExceededError(sdkErr)) {
        markQuotaExceeded();
        return {
          cleared: false,
          stillQuotaExceeded: true,
          error: 'Cloud Firestore daily quota is still exhausted. Local Cache Mode stays active.',
        };
      }
      const sdkCode = typeof sdkErr?.code === 'string' ? sdkErr.code.toLowerCase() : '';
      // A permission-denied or not-found response proves Firestore answered and quota is NOT exhausted
      if (sdkCode === 'permission-denied' || sdkCode === 'not-found') {
        markFirestoreConnectionVerified(uid);
        return { cleared: true, stillQuotaExceeded: false };
      }

      // Single lightweight HTTPS REST GET fallback if WebChannel stalled/timed out
      try {
        const idToken = await auth.currentUser!.getIdToken();
        if (idToken) {
          const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId);
          const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            firebaseConfig.projectId
          )}/databases/${dbId}/documents/stores/${encodeURIComponent(
            storeId
          )}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          try {
            const res = await fetch(endpoint, {
              method: 'GET',
              headers: { Authorization: `Bearer ${idToken}` },
              signal: controller.signal,
            });
            if (res.status === 429) {
              markQuotaExceeded();
              return {
                cleared: false,
                stillQuotaExceeded: true,
                error: 'Cloud Firestore daily quota is still exhausted (HTTP 429).',
              };
            }
            if (!res.ok) {
              let bodyText = '';
              try {
                bodyText = await res.text();
              } catch {}
              if (isQuotaExceededError(bodyText)) {
                markQuotaExceeded();
                return {
                  cleared: false,
                  stillQuotaExceeded: true,
                  error: 'Cloud Firestore daily quota is still exhausted.',
                };
              }
              // 403/404 proves Firestore is reachable and quota has reset
              if (res.status === 403 || res.status === 404) {
                markFirestoreConnectionVerified(uid);
                return { cleared: true, stillQuotaExceeded: false };
              }
              return {
                cleared: false,
                stillQuotaExceeded: false,
                offline: true,
                error: `Cloud check returned HTTP ${res.status}. Your local data remains safe.`,
              };
            }
            markFirestoreConnectionVerified(uid);
            return { cleared: true, stillQuotaExceeded: false };
          } finally {
            clearTimeout(timer);
          }
        }
      } catch (restErr: any) {
        if (isQuotaExceededError(restErr)) {
          markQuotaExceeded();
          return {
            cleared: false,
            stillQuotaExceeded: true,
            error: 'Cloud Firestore daily quota is still exhausted.',
          };
        }
      }

      return {
        cleared: false,
        stillQuotaExceeded: false,
        offline: true,
        error: 'Could not reach Cloud Firestore right now. Stale quota flag cleared; retry when online.',
      };
    }
  };

  activeQuotaProbePromise = runProbe().finally(() => {
    activeQuotaProbePromise = null;
  });
  return activeQuotaProbePromise;
}

export function subscribeToQuotaExceeded(cb: (quotaExceeded: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ quotaExceeded?: boolean }>)?.detail;
    cb(typeof detail?.quotaExceeded === 'boolean' ? detail.quotaExceeded : getIsQuotaExceeded());
  };
  window.addEventListener(CLOUD_QUOTA_CHANGED_EVENT, handler);
  return () => window.removeEventListener(CLOUD_QUOTA_CHANGED_EVENT, handler);
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };

  // Quota exceeded is an account-level tier threshold, not an application code defect or security rule failure
  if (isQuotaExceededError(error)) {
    markQuotaExceeded();
    if (!hasLoggedQuotaNotice) {
      hasLoggedQuotaNotice = true;
      console.warn(
        `[Firestore Quota Notice] Daily quota reached (${path || 'store'}). Switched cleanly to Local Cache Mode (auto re-tests after 20m or midnight Pacific). Upgrade URL: ${FIREBASE_UPGRADE_URL}`
      );
    }
    return errInfo;
  }

  // Handle transient offline mode and network connection timeouts cleanly without spamming console
  const lowerMsg = errInfo.error.toLowerCase();
  if (
    lowerMsg.includes("could not reach cloud firestore backend") ||
    lowerMsg.includes("didn't respond within 10 seconds") ||
    lowerMsg.includes("timed out") ||
    lowerMsg.includes("aborterror") ||
    lowerMsg.includes("failed to fetch") ||
    lowerMsg.includes("networkerror") ||
    lowerMsg.includes("load failed") ||
    lowerMsg.includes("the client is offline") ||
    lowerMsg.includes("failed to get document because the client is offline") ||
    lowerMsg.includes("unavailable") ||
    lowerMsg.includes("offline")
  ) {
    // POS gracefully runs with local memory/storage when offline or temporarily unreachable
    return errInfo;
  }

  console.error('[Firestore Error]:', JSON.stringify(errInfo));
  return errInfo;
}
