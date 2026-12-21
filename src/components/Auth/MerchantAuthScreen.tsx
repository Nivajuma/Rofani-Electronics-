import React, { useState, useEffect } from 'react';
import {
  Store,
  ShieldCheck,
  Cloud,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  LogIn,
  Lock,
  Gift,
  Play,
  Users,
  KeyRound,
  Eye,
  EyeOff,
  LogOut,
  UserCheck,
  Mail,
} from 'lucide-react';
import {
  signInWithGoogleForCloud,
  signInWithGoogleRedirectForCloud,
  signUpWorkerWithEmailPassword,
  signInWorkerWithEmailPassword,
  sendWorkerVerificationEmail,
  sendWorkerPasswordResetEmail,
  getFirebaseAuthConsoleUrl,
} from '../../lib/firebase';
import { PendingStaffInvite, savePendingStaffInvite } from '../../utils/staffInvite';

function formatEnterStorePosLabel(storeName: string): string {
  const trimmed = (storeName || '').trim() || 'Store Workspace';
  return /\bpos$/i.test(trimmed) ? `Enter ${trimmed}` : `Enter ${trimmed} POS`;
}

interface MerchantAuthScreenProps {
  hasOfflineOwnerCache?: boolean;
  onContinueOfflineOwner?: () => void;
  onStartClientDemo?: () => void;
  initialReferralCode?: string;
  onReferralCodeChange?: (code: string) => void;
  staffInvite?: PendingStaffInvite | null;
  staffAuthError?: string | null;
  externalError?: string | null;
  signedInUserEmail?: string | null;
  unverifiedUserEmail?: string | null;
  isVerifyingStaffAccess?: boolean;
  onEmailVerifiedCheck?: () => Promise<boolean> | boolean;
  onSignOutCloud?: () => Promise<void> | void;
  onVerifyStaffPinLogin?: (params: {
    workerName: string;
    pin: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClearStaffInvite?: () => void;
}

export const MerchantAuthScreen: React.FC<MerchantAuthScreenProps> = ({
  hasOfflineOwnerCache = false,
  onContinueOfflineOwner,
  onStartClientDemo,
  initialReferralCode = '',
  onReferralCodeChange,
  staffInvite = null,
  staffAuthError = null,
  externalError = null,
  signedInUserEmail = null,
  unverifiedUserEmail = null,
  isVerifyingStaffAccess = false,
  onEmailVerifiedCheck,
  onSignOutCloud,
  onVerifyStaffPinLogin,
  onClearStaffInvite,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [referralInput, setReferralInput] = useState<string>(initialReferralCode);
  const [unauthorizedDomainInfo, setUnauthorizedDomainInfo] = useState<{
    hostname: string;
    consoleUrl: string;
  } | null>(null);

  // Staff PIN Sign-In state (unconditional hooks at top level)
  const [staffWorkerName, setStaffWorkerName] = useState('');
  const [staffPinInput, setStaffPinInput] = useState('');
  const [showStaffPin, setShowStaffPin] = useState(false);
  const [isPinSubmitting, setIsPinSubmitting] = useState(false);
  const [pinErrorMsg, setPinErrorMsg] = useState<string | null>(null);

  // Worker Email + Password Invite state (unconditional hooks at top level)
  const [workerEmailMode, setWorkerEmailMode] = useState<'signup' | 'signin'>('signup');
  const [workerEmailInput, setWorkerEmailInput] = useState('');
  const [workerPasswordInput, setWorkerPasswordInput] = useState('');
  const [workerConfirmPasswordInput, setWorkerConfirmPasswordInput] = useState('');
  const [showWorkerPassword, setShowWorkerPassword] = useState(false);
  const [isWorkerEmailSubmitting, setIsWorkerEmailSubmitting] = useState(false);
  const [workerEmailError, setWorkerEmailError] = useState<string | null>(null);
  const [workerEmailNotice, setWorkerEmailNotice] = useState<string | null>(null);
  const [isCheckingVerification, setIsCheckingVerification] = useState(false);

  useEffect(() => {
    if (initialReferralCode && !referralInput) {
      setReferralInput(initialReferralCode);
    }
  }, [initialReferralCode]);

  useEffect(() => {
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        setIsLoading(false);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleReferralChange = (val: string) => {
    const cleaned = val.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 32);
    setReferralInput(cleaned);
    if (onReferralCodeChange) {
      onReferralCodeChange(cleaned);
    }
  };

  const applyAuthErrorState = (err: any, fallbackMessage: string) => {
    if (
      err?.isUnauthorizedDomain ||
      err?.code === 'auth/unauthorized-domain' ||
      err?.message?.includes('unauthorized-domain')
    ) {
      setUnauthorizedDomainInfo({
        hostname:
          err?.hostname ||
          (typeof window !== 'undefined' ? window.location.hostname : 'vercel.app'),
        consoleUrl: err?.consoleUrl || getFirebaseAuthConsoleUrl(),
      });
    }
    if (
      err?.isPopupBlocked ||
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/cancelled-popup-request' ||
      err?.code === 'auth/popup-closed-by-user'
    ) {
      setShowRedirectFallback(true);
    }
    setErrorMsg(err?.message || fallbackMessage);
    setIsLoading(false);
  };

  const handleRedirectSignIn = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    setUnauthorizedDomainInfo(null);
    if (staffInvite) {
      savePendingStaffInvite(staffInvite);
    } else if (onReferralCodeChange) {
      onReferralCodeChange(referralInput.trim());
    }
    try {
      await signInWithGoogleRedirectForCloud();
    } catch (err: any) {
      applyAuthErrorState(err, 'Could not start Google redirect sign-in.');
    }
  };

  const handlePopupSignIn = async (allowAutoRedirectFallback: boolean = true) => {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    setUnauthorizedDomainInfo(null);
    if (staffInvite) {
      savePendingStaffInvite(staffInvite);
    } else if (onReferralCodeChange) {
      onReferralCodeChange(referralInput.trim());
    }
    try {
      await signInWithGoogleForCloud();
      // Keep loading spinner visible until onAuthStateChanged routes user into their store
    } catch (err: any) {
      const code = String(err?.code || '');
      const shouldFallbackToRedirect =
        allowAutoRedirectFallback &&
        (err?.shouldAutoRedirect ||
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment');

      if (shouldFallbackToRedirect) {
        try {
          await signInWithGoogleRedirectForCloud();
          return;
        } catch (redirErr: any) {
          applyAuthErrorState(
            redirErr,
            'Could not start redirect sign-in after popup was blocked. Please try again.'
          );
          return;
        }
      }

      applyAuthErrorState(
        err,
        'Sign-in did not complete. Please allow popups or try Redirect Sign-In.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    await handlePopupSignIn(true);
  };

  const handleSwitchGoogleAccount = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      if (onSignOutCloud) {
        await onSignOutCloud();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onVerifyStaffPinLogin || isPinSubmitting) return;
    setPinErrorMsg(null);
    setIsPinSubmitting(true);
    try {
      const result = await onVerifyStaffPinLogin({
        workerName: staffWorkerName,
        pin: staffPinInput,
      });
      if (!result.ok) {
        setPinErrorMsg(result.error || 'Could not verify Staff Name and 4-digit PIN.');
      }
    } catch (err: any) {
      setPinErrorMsg(err?.message || 'Could not verify Staff PIN right now.');
    } finally {
      setIsPinSubmitting(false);
    }
  };

  const handleWorkerEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isWorkerEmailSubmitting) return;
    setWorkerEmailError(null);
    setWorkerEmailNotice(null);
    const cleanEmail = workerEmailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setWorkerEmailError('Please enter the exact email address the shop owner added for you.');
      return;
    }
    if (workerEmailMode === 'signup') {
      if (workerPasswordInput.length < 6) {
        setWorkerEmailError('Create a password with at least 6 characters.');
        return;
      }
      if (workerPasswordInput !== workerConfirmPasswordInput) {
        setWorkerEmailError('Passwords do not match. Please type the same password twice.');
        return;
      }
    } else if (!workerPasswordInput) {
      setWorkerEmailError('Please enter your password.');
      return;
    }
    if (staffInvite) {
      savePendingStaffInvite(staffInvite);
    }
    setIsWorkerEmailSubmitting(true);
    try {
      if (workerEmailMode === 'signup') {
        await signUpWorkerWithEmailPassword(cleanEmail, workerPasswordInput);
        setWorkerEmailNotice(
          `Verification link sent to ${cleanEmail}. Open your email, tap the link, then come back and tap "I Verified — Join Shop".`
        );
      } else {
        const user = await signInWorkerWithEmailPassword(cleanEmail, workerPasswordInput);
        if (!user.emailVerified) {
          setWorkerEmailNotice(
            `Please verify ${cleanEmail} first using the link in your inbox, then tap "I Verified — Join Shop".`
          );
        }
      }
    } catch (err: any) {
      setWorkerEmailError(err?.message || 'Could not complete email sign-in.');
    } finally {
      setIsWorkerEmailSubmitting(false);
    }
  };

  const handleResendWorkerVerification = async () => {
    setWorkerEmailError(null);
    setWorkerEmailNotice(null);
    setIsWorkerEmailSubmitting(true);
    try {
      await sendWorkerVerificationEmail();
      setWorkerEmailNotice('New verification email sent! Check your inbox and Spam/Junk folder.');
    } catch (err: any) {
      setWorkerEmailError(err?.message || 'Could not resend verification email right now.');
    } finally {
      setIsWorkerEmailSubmitting(false);
    }
  };

  const handleCheckWorkerVerified = async () => {
    if (!onEmailVerifiedCheck || isCheckingVerification) return;
    setWorkerEmailError(null);
    setWorkerEmailNotice(null);
    setIsCheckingVerification(true);
    try {
      const ok = await onEmailVerifiedCheck();
      if (!ok) {
        setWorkerEmailError(
          'Your email is not verified yet. Open your email app, tap the verification link, then try again.'
        );
      }
    } catch (err: any) {
      setWorkerEmailError(err?.message || 'Could not check verification status. Try again.');
    } finally {
      setIsCheckingVerification(false);
    }
  };

  const handleWorkerForgotPassword = async () => {
    setWorkerEmailError(null);
    setWorkerEmailNotice(null);
    try {
      await sendWorkerPasswordResetEmail(workerEmailInput);
      setWorkerEmailNotice('Password reset link sent to your email. Check your inbox and Spam folder.');
    } catch (err: any) {
      setWorkerEmailError(err?.message || 'Could not send reset email.');
    }
  };

  if (staffInvite) {
    const cleanStoreName = staffInvite.storeName || 'Store Workspace';
    const combinedStaffError = staffAuthError || errorMsg || externalError;
    const enterStoreButtonLabel = formatEnterStorePosLabel(cleanStoreName);

    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
        <div className="w-full max-w-xl bg-slate-800 border border-slate-700 rounded-3xl overflow-hidden shadow-2xl">
          {/* Staff Invite Header */}
          <div className="p-6 sm:p-7 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border-b border-slate-700 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400 shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    <Users className="w-3 h-3" />
                    Staff &amp; Manager Sign-In
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                    Join {cleanStoreName} as Staff
                  </h1>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold shrink-0">
                Staff &amp; Manager Terminal
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              You are connecting directly to <strong className="text-white">{cleanStoreName}</strong>. No new shop or trial account will be created. Create your own Email &amp; Password below, use your Google email, or sign in with your 4-digit Staff PIN.
            </p>
          </div>

          {/* Staff Auth Body */}
          <div className="p-6 sm:p-7 space-y-5">
            {isVerifyingStaffAccess && (
              <div className="bg-sky-950/60 border border-sky-500/40 rounded-2xl p-3.5 text-xs text-sky-200 flex items-center gap-2.5 font-semibold">
                <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                <span>Verifying your staff authorization for {cleanStoreName}...</span>
              </div>
            )}

            {combinedStaffError && (
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-2xl p-3.5 text-xs text-rose-200 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{combinedStaffError}</span>
                </div>
                {unauthorizedDomainInfo && (
                  <a
                    href={unauthorizedDomainInfo.consoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline"
                  >
                    Open Firebase Authorized Domains ({unauthorizedDomainInfo.hostname})
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {/* Option 0: Invited Worker Email + Own Password */}
            <div className="bg-slate-900 border border-sky-500/35 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                  <h2 className="text-xs font-extrabold text-white">
                    Join with Your Own Email &amp; Password
                  </h2>
                </div>
                {!unverifiedUserEmail && (
                  <div className="flex items-center bg-slate-800 border border-slate-700 rounded-lg p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkerEmailMode('signup');
                        setWorkerEmailError(null);
                        setWorkerEmailNotice(null);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer ${
                        workerEmailMode === 'signup'
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Create Password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWorkerEmailMode('signin');
                        setWorkerEmailError(null);
                        setWorkerEmailNotice(null);
                      }}
                      className={`px-2 py-1 rounded-md transition cursor-pointer ${
                        workerEmailMode === 'signin'
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>

              {unverifiedUserEmail ? (
                <div className="space-y-2.5 text-xs">
                  <div className="bg-amber-950/60 border border-amber-500/40 rounded-xl p-3 text-amber-200 leading-relaxed">
                    <strong className="text-white block mb-1">Confirm your email to join {cleanStoreName}</strong>
                    We sent a verification link to <strong className="text-white">{unverifiedUserEmail}</strong>. Open your email, click the link, then tap the button below.
                  </div>
                  {workerEmailError && (
                    <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-[11px] text-rose-200">
                      {workerEmailError}
                    </div>
                  )}
                  {workerEmailNotice && (
                    <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-3 py-2 text-[11px] text-emerald-200">
                      {workerEmailNotice}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCheckWorkerVerified}
                      disabled={isCheckingVerification}
                      className="flex-1 min-w-[160px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isCheckingVerification ? 'Checking...' : 'I Verified — Join Shop'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResendWorkerVerification}
                      disabled={isWorkerEmailSubmitting}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs cursor-pointer"
                    >
                      Resend Link
                    </button>
                    <button
                      type="button"
                      onClick={handleSwitchGoogleAccount}
                      disabled={isLoading}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-bold text-xs cursor-pointer"
                    >
                      Use Different Email
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleWorkerEmailSubmit} className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Your Invited Email Address
                    </label>
                    <input
                      type="email"
                      value={workerEmailInput}
                      onChange={(e) => {
                        setWorkerEmailInput(e.target.value);
                        if (workerEmailError) setWorkerEmailError(null);
                      }}
                      placeholder="worker@gmail.com"
                      autoComplete="email"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  <div className={workerEmailMode === 'signup' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : ''}>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                        {workerEmailMode === 'signup' ? 'Create Your Password' : 'Your Password'}
                      </label>
                      <div className="relative">
                        <input
                          type={showWorkerPassword ? 'text' : 'password'}
                          value={workerPasswordInput}
                          onChange={(e) => {
                            setWorkerPasswordInput(e.target.value);
                            if (workerEmailError) setWorkerEmailError(null);
                          }}
                          placeholder="At least 6 characters"
                          autoComplete={workerEmailMode === 'signup' ? 'new-password' : 'current-password'}
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 pr-9 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowWorkerPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                          aria-label={showWorkerPassword ? 'Hide password' : 'Show password'}
                        >
                          {showWorkerPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    {workerEmailMode === 'signup' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Repeat Password
                        </label>
                        <input
                          type={showWorkerPassword ? 'text' : 'password'}
                          value={workerConfirmPasswordInput}
                          onChange={(e) => {
                            setWorkerConfirmPasswordInput(e.target.value);
                            if (workerEmailError) setWorkerEmailError(null);
                          }}
                          placeholder="Type password again"
                          autoComplete="new-password"
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    )}
                  </div>

                  {workerEmailError && (
                    <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-[11px] text-rose-200 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{workerEmailError}</span>
                    </div>
                  )}
                  {workerEmailNotice && (
                    <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{workerEmailNotice}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isWorkerEmailSubmitting}
                    className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {isWorkerEmailSubmitting ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>
                      {isWorkerEmailSubmitting
                        ? 'Please wait...'
                        : workerEmailMode === 'signup'
                        ? `Create Password & Join ${cleanStoreName}`
                        : `Sign In to ${cleanStoreName}`}
                    </span>
                  </button>

                  {workerEmailMode === 'signin' && (
                    <div className="text-right">
                      <button
                        type="button"
                        onClick={handleWorkerForgotPassword}
                        className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Option 1: Worker Name / Phone / Email + 4-digit Staff PIN */}
            {onVerifyStaffPinLogin && (
              <form
                onSubmit={handlePinSubmit}
                className="bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
                    <h2 className="text-xs font-extrabold text-white">
                      Sign In with Name, Phone, or Email + 4-Digit PIN
                    </h2>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400">Staff &amp; Manager Terminal</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Worker Name, Phone, or Email
                    </label>
                    <input
                      type="text"
                      value={staffWorkerName}
                      onChange={(e) => {
                        setStaffWorkerName(e.target.value);
                        if (pinErrorMsg) setPinErrorMsg(null);
                      }}
                      placeholder="e.g. Grace, 0712..., or email"
                      autoComplete="username"
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      4-Digit Staff PIN
                    </label>
                    <div className="relative">
                      <input
                        type={showStaffPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={4}
                        value={staffPinInput}
                        onChange={(e) => {
                          setStaffPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                          if (pinErrorMsg) setPinErrorMsg(null);
                        }}
                        placeholder="••••"
                        autoComplete="one-time-code"
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 pr-9 text-xs font-mono tracking-widest text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowStaffPin((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        aria-label={showStaffPin ? 'Hide PIN' : 'Show PIN'}
                      >
                        {showStaffPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                {pinErrorMsg && (
                  <div className="bg-amber-950/60 border border-amber-500/40 rounded-xl px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{pinErrorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isPinSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{isPinSubmitting ? 'Verifying Staff PIN...' : enterStoreButtonLabel}</span>
                </button>
              </form>
            )}

            {/* Divider */}
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-700" />
              <span className="font-semibold uppercase tracking-wider">Or Google Staff Email</span>
              <div className="h-px flex-1 bg-slate-700" />
            </div>

            {/* Option 2: Authorized Google Email */}
            <div className="space-y-2.5">
              {signedInUserEmail ? (
                <div className="bg-slate-900 border border-slate-700 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs min-w-0">
                    <div className="text-slate-400 text-[11px]">Signed in Google account</div>
                    <div className="font-bold text-white truncate">{signedInUserEmail}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchGoogleAccount}
                    disabled={isLoading || isVerifyingStaffAccess}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                  >
                    <LogOut className="w-3.5 h-3.5 text-amber-400" />
                    <span>Switch Google Account</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isLoading || isVerifyingStaffAccess}
                  className="w-full py-3.5 px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-sky-500/20 transition cursor-pointer"
                >
                  {isLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>
                    {isLoading ? 'Connecting Google Account...' : 'Sign In with Authorized Google Email'}
                  </span>
                </button>
              )}

              {(showRedirectFallback || combinedStaffError) && !signedInUserEmail && (
                <button
                  type="button"
                  onClick={handleRedirectSignIn}
                  disabled={isLoading || isVerifyingStaffAccess}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-950 border border-slate-700 text-slate-200 font-semibold text-xs transition cursor-pointer"
                >
                  Popup blocked? Sign in via Redirect
                </button>
              )}
            </div>

            {/* Staff Permissions Summary & Owner Switch */}
            <div className="bg-slate-900/70 border border-slate-700/70 rounded-2xl p-3.5 space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center gap-2 text-slate-200 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Staff Access Policy</span>
              </div>
              <p className="leading-relaxed">
                Cashiers connect straight to <strong className="text-white">{cleanStoreName}</strong> for POS checkout, customer orders, and stock lookup. Owner billing, profit margins, and stock reset stay restricted to the shop owner.
              </p>
            </div>

            {onClearStaffInvite && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={onClearStaffInvite}
                  className="text-[11px] font-semibold text-slate-400 hover:text-sky-300 underline underline-offset-4 transition cursor-pointer"
                >
                  Shop owner? Switch to Owner Sign-In / Registration
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 bg-[#1e293b] border border-slate-700/70 rounded-3xl overflow-hidden shadow-2xl">
        {/* Left Value Proposition */}
        <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col justify-between bg-gradient-to-br from-[#0f172a] via-[#162033] to-[#1e293b] border-b lg:border-b-0 lg:border-r border-slate-700/70 space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-white tracking-tight">
                  Rofani POS Cloud
                </h1>
                <p className="text-[11px] text-slate-400">
                  Multi-Tenant Retail &amp; Boutique Management SaaS
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                {referralInput.trim()
                  ? '22-Day Free Trial (Referral Bonus Applied!)'
                  : '7-Day Free Trial for New Shopkeepers'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                Run fast sales, track live stock &amp; accept M-Pesa privately.
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Every business owner gets an isolated private cloud workspace — fast checkout, real-time stock tracking, M-Pesa options, multi-shop support, and local/email backups stay 100% yours.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="bg-[#0f172a]/80 border border-slate-700/70 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Monthly Shop Plan</span>
                  <span className="text-xs font-extrabold text-sky-400">KSh 500/mo</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Fast POS, Stock Tracking, M-Pesa Options, Multi-Shop &amp; Backups.
                </p>
              </div>
              <div className="bg-[#0f172a]/80 border border-emerald-500/30 rounded-2xl p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Annual Business</span>
                  <span className="text-xs font-extrabold text-emerald-400">KSh 5,000/yr</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Save KSh 1,000 per year + Priority Support.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 pt-2 border-t border-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-sky-400" />
              Multi-Shop Isolation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              Local &amp; Email Backups
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              M-Pesa Till &amp; STK
            </span>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-2 p-6 sm:p-8 flex flex-col justify-center space-y-4 bg-[#1e293b]">
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-white">Sign In or Register Shop</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in with your Google account to open your existing shop or create a brand-new private store with a 7-day free trial (22 days with a referral code).
            </p>
          </div>

          {/* Optional Referral Code Input */}
          <div className="bg-[#0f172a]/80 border border-slate-700/80 rounded-2xl p-3 space-y-1.5">
            <label className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5 text-amber-400" />
                Referral Code (Optional)
              </span>
              {referralInput.trim() && (
                <span className="text-[10px] text-emerald-300 font-bold">
                  +15 Bonus Days Ready
                </span>
              )}
            </label>
            <input
              type="text"
              value={referralInput}
              onChange={(e) => handleReferralChange(e.target.value)}
              placeholder="e.g. ROFANI-NIVA78"
              className="w-full bg-[#1e293b] border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono uppercase text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
            />
          </div>

          {(errorMsg || externalError) && (
            <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg || externalError}</span>
              </div>
              {unauthorizedDomainInfo && (
                <a
                  href={unauthorizedDomainInfo.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline"
                >
                  Open Firebase Authorized Domains ({unauthorizedDomainInfo.hostname})
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-3.5 px-4 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-sky-500/20 transition cursor-pointer"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{isLoading ? 'Connecting Account...' : 'Continue with Google'}</span>
            </button>

            {(showRedirectFallback || errorMsg || externalError) && (
              <button
                type="button"
                onClick={handleRedirectSignIn}
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0f172a] hover:bg-slate-900 border border-slate-700 text-slate-200 font-semibold text-xs transition cursor-pointer"
              >
                Popup blocked? Sign in via Redirect
              </button>
            )}

            {onStartClientDemo && (
              <button
                type="button"
                id="btn-auth-launch-client-demo"
                onClick={onStartClientDemo}
                className="w-full py-3 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700/90 border border-slate-600/80 text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400 fill-current shrink-0" />
                <span>Try Live Client Demo (No Sign-In)</span>
              </button>
            )}
          </div>

          <div className="bg-[#0f172a]/70 border border-slate-700/60 rounded-2xl p-3.5 space-y-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-2 text-slate-200 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>What happens next?</span>
            </div>
            <p className="leading-relaxed">
              • <strong className="text-white">New shopkeepers:</strong> Enter your Store Name, Phone &amp; optional M-Pesa Till/Paybill to start your {referralInput.trim() ? '22-day referral trial' : '7-day free trial'} immediately.
            </p>
            <p className="leading-relaxed">
              • <strong className="text-white">Existing owners:</strong> Your private store catalog, sales &amp; settings load automatically.
            </p>
          </div>

          {hasOfflineOwnerCache && onContinueOfflineOwner && (
            <button
              type="button"
              onClick={onContinueOfflineOwner}
              className="w-full py-2 text-[11px] font-semibold text-slate-400 hover:text-sky-300 underline underline-offset-4 transition cursor-pointer"
            >
              Continue with cached Rofani POS offline terminal
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
