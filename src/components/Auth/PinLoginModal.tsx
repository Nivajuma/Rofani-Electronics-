import React, { useState, useEffect, useMemo } from 'react';
import {
  Lock,
  KeyRound,
  ShieldCheck,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Delete,
  ShoppingBag,
  ChevronRight,
  Eye,
  EyeOff,
  User as UserIcon,
  ShieldAlert,
  Mail,
  Key,
  HelpCircle,
  Check,
  ArrowLeft,
  Sparkles,
  Search,
  Users,
  Filter,
  X,
  Fingerprint
} from 'lucide-react';
import { User, Role } from '../../types';
import {
  hasRole,
  getUserRoles,
  DEFAULT_ROLE_WORKER_PERMISSIONS,
  ALL_ROLES,
  formatRoleDisplayLabel,
} from '../../utils/permissions';
import { BiometricScannerModal } from './BiometricScannerModal';
import { isUserBiometricEnrolled } from '../../utils/biometricAuth';

interface PinLoginModalProps {
  users: User[];
  currentUser: User | null;
  initialTargetUser?: User | null;
  onLoginSuccess: (user: User) => void;
  isOpen: boolean;
  onClose?: () => void;
  isMandatory?: boolean;
  masterPin?: string;
  storeName?: string;
  recoveryEmail?: string;
  emergencyKey?: string;
  onResetAdminPin?: (newPin: string, targetUserId: string) => Promise<void> | void;
  onResetMasterPin?: (newMasterPin: string) => Promise<void> | void;
  biometricUnlockEnabled?: boolean;
  authenticatedOwnerEmail?: string;
}

export const PinLoginModal: React.FC<PinLoginModalProps> = ({
  users,
  currentUser,
  initialTargetUser,
  onLoginSuccess,
  isOpen,
  onClose,
  isMandatory = false,
  masterPin = '',
  storeName = 'Rofani POS',
  recoveryEmail = 'NivaJuma@gmail.com',
  emergencyKey = 'ROFANI-RESET-2026',
  onResetAdminPin,
  onResetMasterPin,
  biometricUnlockEnabled = true,
  authenticatedOwnerEmail = '',
}) => {
  // Always require the employee to select their own account on mandatory startup/terminal lock
  const [selectedUser, setSelectedUser] = useState<User | null>(
    initialTargetUser || (isMandatory ? null : (currentUser || null))
  );
  const [pinInput, setPinInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showPinText, setShowPinText] = useState<boolean>(false);
  const [loginMode, setLoginMode] = useState<'staff' | 'master'>('staff');
  const [showBiometricModal, setShowBiometricModal] = useState<boolean>(false);
  const [useKeyboardInput, setUseKeyboardInput] = useState<boolean>(false);

  // Worker search and filter state for selecting workers easily
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [activeMobileTab, setActiveMobileTab] = useState<'workers' | 'keypad'>('workers');

  // Emergency Admin PIN Recovery State
  const [showRecoveryView, setShowRecoveryView] = useState<boolean>(false);
  const [recoveryMethod, setRecoveryMethod] = useState<'email' | 'key'>('email');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState<string>('');
  const [isRecoveryVerified, setIsRecoveryVerified] = useState<boolean>(false);
  const [targetAdminUser, setTargetAdminUser] = useState<User | null>(null);
  const [newAdminPin, setNewAdminPin] = useState<string>('');
  const [showNewAdminPin, setShowNewAdminPin] = useState<boolean>(false);
  const [syncMasterPasscode, setSyncMasterPasscode] = useState<boolean>(true);
  const [recoveryError, setRecoveryError] = useState<string>('');
  const [recoverySuccessNotice, setRecoverySuccessNotice] = useState<string>('');
  const [showAlternativeHelp, setShowAlternativeHelp] = useState<boolean>(false);

  // Filtered workers list for fast selection (checks across all assigned roles)
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && !hasRole(u, roleFilter as Role)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = u.name?.toLowerCase().includes(q);
        const matchUsername = u.username?.toLowerCase().includes(q);
        const matchAccountType = u.accountType?.toLowerCase().includes(q);
        const roles = getUserRoles(u);
        const matchRole = roles.some((r) => r.toLowerCase().includes(q));
        const matchEmail = u.email?.toLowerCase().includes(q);
        return matchName || matchUsername || matchAccountType || matchRole || matchEmail;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter]);

  // Reset inputs and require clean staff selection whenever the lock screen opens
  useEffect(() => {
    if (isOpen) {
      if (initialTargetUser) {
        setSelectedUser(initialTargetUser);
        setActiveMobileTab('keypad');
      } else if (isMandatory) {
        setSelectedUser(null);
        setActiveMobileTab('workers');
      } else if (currentUser) {
        setSelectedUser(currentUser);
        setActiveMobileTab('keypad');
      } else {
        setSelectedUser(null);
        setActiveMobileTab('workers');
      }
      setPinInput('');
      setErrorMsg('');
      setLoginMode('staff');
      setSearchQuery('');
      setRoleFilter('all');
      setShowRecoveryView(false);
      setIsRecoveryVerified(false);
      setRecoveryIdentifier('');
      setNewAdminPin('');
      setShowNewAdminPin(false);
      setRecoveryError('');
      setRecoverySuccessNotice('');
      setShowBiometricModal(false);
      setUseKeyboardInput(false);
    }
  }, [isOpen, isMandatory, currentUser, initialTargetUser]);

  const requiresTextPassword =
    /[^0-9]/.test(masterPin || '') || /[^0-9]/.test(selectedUser?.pin || '');
  const showPasswordTextField = useKeyboardInput || requiresTextPassword;

  const handleBiometricSuccess = (user: User) => {
    setShowBiometricModal(false);
    let finalUser = user;
    if (hasRole(user, 'Admin') || user.id === 'usr-1') {
      finalUser = {
        ...user,
        role: user.role === 'Admin' ? user.role : 'Admin',
        roles: Array.from(new Set([...(user.roles || []), 'Admin' as Role])),
        permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
      };
    }
    onLoginSuccess(finalUser);
  };

  const handleSelectUser = (user: User) => {
    setSelectedUser(user);
    setPinInput('');
    setErrorMsg('');
    setActiveMobileTab('keypad'); // On mobile screens, automatically transition to keypad
  };

  const handleKeyPress = (num: string) => {
    if (loginMode === 'staff' && !selectedUser) {
      setErrorMsg('Please select your staff account from the list first.');
      return;
    }

    if (pinInput.length < 32) {
      const nextPin = pinInput + num;
      setPinInput(nextPin);
      setErrorMsg('');
      const cleanMaster = (masterPin || '').trim();

      if (loginMode === 'master') {
        if (!cleanMaster) {
          setErrorMsg('No Store Master PIN is configured yet. Sign in with the owner Google account or set a Master PIN in Store Settings.');
          return;
        }
        if (nextPin.length === cleanMaster.length || nextPin === cleanMaster) {
          verifyMasterPin(nextPin);
        }
      } else {
        const targetPin = (selectedUser?.pin || '').trim();
        const isMatch =
          (Boolean(targetPin) && nextPin === targetPin) ||
          (Boolean(cleanMaster) && nextPin === cleanMaster);

        if (isMatch || (targetPin && nextPin.length === targetPin.length)) {
          verifyPin(nextPin, selectedUser);
        }
      }
    }
  };

  const handleBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setErrorMsg('');
  };

  const handleClear = () => {
    setPinInput('');
    setErrorMsg('');
  };

  const resolveAdminLoginUser = (): User => {
    let adminUser =
      users.find((u) => hasRole(u, 'Admin')) ||
      users.find((u) => u.id === 'usr-1') ||
      users.find((u) => u.email?.toLowerCase().includes('admin')) ||
      users[0] || {
        id: 'usr-owner',
        name: authenticatedOwnerEmail || 'Store Owner',
        role: 'Admin' as Role,
        roles: ['Admin' as Role],
        email: authenticatedOwnerEmail || '',
        pin: '',
        status: 'active' as const,
      };

    if (!hasRole(adminUser, 'Admin')) {
      adminUser = {
        ...adminUser,
        role: 'Admin',
        roles: Array.from(new Set([...(adminUser.roles || []), 'Admin' as Role])),
        permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
      };
    }
    return adminUser;
  };

  const verifyMasterPin = (pinToTest: string) => {
    const cleanPin = pinToTest.trim();
    const cleanMaster = (masterPin || '').trim();
    if (!cleanMaster) {
      setErrorMsg('No Store Master PIN is set yet. Use the verified owner Google unlock or set a Master PIN in Store Settings.');
      setPinInput('');
      return;
    }
    if (cleanPin === cleanMaster) {
      setErrorMsg('');
      setPinInput('');
      onLoginSuccess(resolveAdminLoginUser());
    } else {
      setErrorMsg('Incorrect Store Master PIN / Password. Please try again or tap "Forgot PIN?"');
      setPinInput('');
    }
  };

  const verifyPin = (pinToTest: string, userToTest: User | null) => {
    if (!userToTest) {
      setErrorMsg('Please select your staff account first.');
      return;
    }

    const cleanPin = pinToTest.trim();
    const targetPin = (userToTest.pin || '').trim();
    const cleanMaster = (masterPin || '').trim();
    const isStaleDefaultAdminPin =
      targetPin === '1234' &&
      (hasRole(userToTest, 'Admin') || userToTest.id === 'usr-owner' || userToTest.id === 'usr-1') &&
      cleanMaster !== '1234';

    const isMatch =
      (Boolean(targetPin) && !isStaleDefaultAdminPin && cleanPin === targetPin) ||
      (Boolean(cleanMaster) && cleanPin === cleanMaster);

    if (isMatch) {
      setErrorMsg('');
      setPinInput('');
      let finalUser = userToTest;
      // If logging in as admin, ensure they have Admin role and full master permissions
      if (hasRole(userToTest, 'Admin') || userToTest.id === 'usr-1') {
        finalUser = {
          ...userToTest,
          role: userToTest.role === 'Admin' ? userToTest.role : 'Admin',
          roles: Array.from(new Set([...(userToTest.roles || []), 'Admin' as Role])),
          permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] },
        };
      }
      onLoginSuccess(finalUser);
    } else {
      setErrorMsg('Incorrect PIN / Password. Please try again.');
      setPinInput('');
    }
  };

  // Keyboard navigation support
  useEffect(() => {
    if (!isOpen || showRecoveryView) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Enter') {
        if (loginMode === 'master') {
          verifyMasterPin(pinInput);
        } else if (selectedUser) {
          verifyPin(pinInput, selectedUser);
        }
      } else if (e.key === 'Escape' && onClose && !isMandatory) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedUser, loginMode, pinInput, masterPin, showRecoveryView]);

  // Recovery verification logic
  const handleVerifyRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');

    const trimmedInput = recoveryIdentifier.trim();
    if (!trimmedInput) {
      setRecoveryError(
        recoveryMethod === 'email'
          ? 'Please enter your owner email address.'
          : 'Please enter the emergency reset key.'
      );
      return;
    }

    const adminAccounts = users.filter((u) => u.role === 'Admin');
    const defaultAdmin = adminAccounts[0] || users[0];

    if (recoveryMethod === 'email') {
      const lowerInput = trimmedInput.toLowerCase();
      const validEmails = [
        recoveryEmail.toLowerCase(),
        'nivajuma@gmail.com',
        ...adminAccounts.map((a) => (a.email || '').toLowerCase()).filter(Boolean),
      ];

      if (validEmails.includes(lowerInput)) {
        setIsRecoveryVerified(true);
        setTargetAdminUser(defaultAdmin);
        setNewAdminPin('');
        setShowNewAdminPin(false);
        setRecoveryError('');
      } else {
        setRecoveryError(
          'Email does not match the registered store owner account. Check spelling or use the Emergency Key.'
        );
      }
    } else {
      const validKey = (emergencyKey || 'ROFANI-RESET-2026').trim().toUpperCase();
      if (trimmedInput.toUpperCase() === validKey) {
        setIsRecoveryVerified(true);
        setTargetAdminUser(defaultAdmin);
        setNewAdminPin('');
        setShowNewAdminPin(false);
        setRecoveryError('');
      } else {
        setRecoveryError('Invalid Emergency Reset Key. Try again or verify store configuration.');
      }
    }
  };

  // Save new PIN and log in immediately
  const handleCompleteReset = async () => {
    if (!targetAdminUser) return;
    if (!newAdminPin || newAdminPin.length < 4) {
      setRecoveryError('Please specify a PIN of at least 4 digits.');
      return;
    }

    setRecoveryError('');
    setRecoverySuccessNotice('Saving new credentials and syncing with Cloud Firestore...');

    try {
      if (onResetAdminPin) {
        await onResetAdminPin(newAdminPin, targetAdminUser.id);
      }
      if (syncMasterPasscode && onResetMasterPin) {
        await onResetMasterPin(newAdminPin);
      }

      setRecoverySuccessNotice('PIN reset successfully! Unlocking terminal as Admin...');
      const updatedUser: User = { ...targetAdminUser, pin: newAdminPin };

      setTimeout(() => {
        setShowRecoveryView(false);
        setIsRecoveryVerified(false);
        onLoginSuccess(updatedUser);
      }, 500);
    } catch (err: any) {
      setRecoveryError(err?.message || 'Could not complete PIN reset. Please try again.');
      setRecoverySuccessNotice('');
    }
  };

  const roleBadges: Record<string, string> = {
    Admin: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    Manager: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    Cashier: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    'Inventory Staff': 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    'Sales Role': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    'Stock Ins Role': 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    'Stock Setup Role': 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    'Expenses Role': 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  };

  const ROLE_PRIORITY = [
    'Admin',
    'Manager',
    'Cashier',
    'Inventory Staff',
    'Sales Role',
    'Stock Ins Role',
    'Stock Setup Role',
    'Expenses Role',
  ];

  const getPrimaryRole = (u: User): { key: string; label: string } => {
    const roles = getUserRoles(u);
    const matched = ROLE_PRIORITY.find((r) =>
      roles.some((ur) => ur.toLowerCase() === r.toLowerCase()) ||
      (u.accountType || '').toLowerCase() === r.toLowerCase() ||
      (u.role || '').toLowerCase() === r.toLowerCase()
    );
    const raw = (matched || u.accountType || u.role || roles[0] || 'Staff').trim();
    const label = formatRoleDisplayLabel(raw) || raw;
    return { key: matched || raw, label };
  };

  const getUserInitials = (name?: string): string => {
    const parts = (name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md overflow-y-auto p-2 sm:p-4 flex items-center justify-center min-h-[100dvh]">
      <div className="my-auto bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[96dvh] sm:max-h-[92dvh]">
        {showRecoveryView ? (
          /* ================= EMERGENCY ADMIN RECOVERY SCREEN ================= */
          <div className="p-6 sm:p-10 flex flex-col justify-between min-h-[520px]">
            <div className="max-w-2xl mx-auto w-full space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between border-b border-slate-800 pb-5">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      Admin Emergency Account Recovery
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Verify store ownership to reset your Admin PIN or Master Passcode immediately.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowRecoveryView(false);
                    setIsRecoveryVerified(false);
                    setRecoveryError('');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Login</span>
                </button>
              </div>

              {!isRecoveryVerified ? (
                /* STEP 1: VERIFY STORE OWNERSHIP */
                <div className="bg-slate-950/60 border border-slate-800/90 rounded-2xl p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Step 1: Verify Store Ownership
                    </span>
                    <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryMethod('email');
                          setRecoveryError('');
                        }}
                        className={`px-3 py-1 text-xs rounded-lg font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                          recoveryMethod === 'email'
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Owner Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryMethod('key');
                          setRecoveryError('');
                        }}
                        className={`px-3 py-1 text-xs rounded-lg font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                          recoveryMethod === 'key'
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Key className="w-3.5 h-3.5" />
                        <span>Emergency Key</span>
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleVerifyRecovery} className="space-y-4">
                    {recoveryMethod === 'email' ? (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Registered Store Owner Email:
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                          <input
                            type="email"
                            required
                            value={recoveryIdentifier}
                            onChange={(e) => setRecoveryIdentifier(e.target.value)}
                            placeholder="e.g. NivaJuma@gmail.com or admin@rofani.co.ke"
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5">
                          Enter your store owner email address to verify identity and unlock reset controls.
                        </p>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Store Emergency Master Key:
                        </label>
                        <div className="relative">
                          <Key className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                          <input
                            type="text"
                            required
                            value={recoveryIdentifier}
                            onChange={(e) => setRecoveryIdentifier(e.target.value)}
                            placeholder="Enter store emergency key"
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-sm font-mono focus:outline-none focus:border-amber-500"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5">
                          Default emergency key: <span className="font-mono text-amber-400">ROFANI-RESET-2026</span>
                        </p>
                      </div>
                    )}

                    {recoveryError && (
                      <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{recoveryError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm rounded-xl transition shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify Store Ownership</span>
                    </button>
                  </form>
                </div>
              ) : (
                /* STEP 2: SET NEW ADMIN PIN */
                <div className="bg-slate-950/60 border border-emerald-900/40 rounded-2xl p-6 space-y-5">
                  <div className="p-3 bg-emerald-950/40 border border-emerald-800/40 rounded-xl text-emerald-300 text-xs flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        Store Ownership Verified! Resetting credentials for{' '}
                        <strong>{targetAdminUser?.name || 'Administrator'}</strong>.
                      </span>
                    </div>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-200">
                      Authorized
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Choose New Admin 4-Digit PIN:
                      </label>
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <input
                            type={showNewAdminPin ? 'text' : 'password'}
                            maxLength={8}
                            value={newAdminPin}
                            onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, ''))}
                            placeholder="••••"
                            className="w-44 px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-white text-lg font-mono font-bold tracking-widest text-center focus:outline-none focus:border-emerald-500 pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewAdminPin(!showNewAdminPin)}
                            className="absolute right-2.5 top-3 text-slate-400 hover:text-white transition cursor-pointer"
                            title={showNewAdminPin ? 'Hide PIN' : 'Show PIN'}
                          >
                            {showNewAdminPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const rand = Math.floor(1000 + Math.random() * 9000).toString();
                            setNewAdminPin(rand);
                            setShowNewAdminPin(true);
                          }}
                          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition border border-slate-700 cursor-pointer flex items-center gap-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Generate Secure PIN</span>
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-300 select-none">
                      <input
                        type="checkbox"
                        checked={syncMasterPasscode}
                        onChange={(e) => setSyncMasterPasscode(e.target.checked)}
                        className="w-4 h-4 text-emerald-500 bg-slate-900 border-slate-700 rounded focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>Also synchronize the Store Master Passcode to match this new PIN</span>
                    </label>

                    {recoveryError && (
                      <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{recoveryError}</span>
                      </div>
                    )}

                    {recoverySuccessNotice && (
                      <div className="p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-xl text-xs flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{recoverySuccessNotice}</span>
                      </div>
                    )}

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleCompleteReset}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded-xl transition shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Save New PIN & Log In to Terminal</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Alternative Recovery Methods Collapsible */}
              <div className="pt-3 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setShowAlternativeHelp(!showAlternativeHelp)}
                  className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
                  <span>Other ways to recover without this screen</span>
                </button>

                {showAlternativeHelp && (
                  <div className="mt-3 p-3.5 bg-slate-950 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-2">
                    <p className="flex items-start gap-2">
                      <strong className="text-slate-200 shrink-0">1. Realtime Phone Reset:</strong>
                      If any other store phone or tablet is already open, have a manager open the "Staff Management" screen and edit your PIN directly.
                    </p>
                    <p className="flex items-start gap-2">
                      <strong className="text-slate-200 shrink-0">2. Firebase Console:</strong>
                      As the project owner, you can view or update the <span className="font-mono text-sky-300">users</span> collection directly in your Firebase Firestore console.
                    </p>
                    <p className="flex items-start gap-2">
                      <strong className="text-slate-200 shrink-0">3. Master Passcode:</strong>
                      Enter your store master passcode on the "Master Store PIN" tab to unlock this terminal.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= STANDARD PIN LOGIN SCREEN ================= */
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Mobile View Switcher (Only on screens < md) */}
            <div className="md:hidden flex items-center justify-between bg-slate-950 border-b border-slate-800 px-3 py-2 shrink-0">
              <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 w-full gap-1">
                <button
                  type="button"
                  onClick={() => setActiveMobileTab('workers')}
                  className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeMobileTab === 'workers'
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>1. Staff List ({filteredUsers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMobileTab('keypad')}
                  className={`flex-1 py-1.5 px-2 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeMobileTab === 'keypad'
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>2. PIN Pad {selectedUser ? `(${selectedUser.name.split(' ')[0]})` : ''}</span>
                </button>
              </div>
            </div>

            {/* Main Split Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto min-h-0">
              {/* LEFT PANEL: STAFF ACCOUNT SELECTOR */}
              <div
                className={`md:col-span-5 bg-slate-950/60 border-b md:border-b-0 md:border-r border-slate-800 p-4 sm:p-5 flex-col justify-between overflow-y-auto ${
                  activeMobileTab === 'workers' ? 'flex' : 'hidden md:flex'
                }`}
              >
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-9 h-9 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-sm text-slate-100 tracking-wide uppercase truncate">
                        {storeName}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {isMandatory ? 'Security Passcode Protected' : 'Terminal Authentication'}
                      </p>
                    </div>
                  </div>

                  {/* Login Mode Selector Tabs */}
                  <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 mb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('staff');
                        setPinInput('');
                        setErrorMsg('');
                      }}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                        loginMode === 'staff'
                          ? 'bg-sky-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Staff PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('master');
                        setPinInput('');
                        setErrorMsg('');
                        setActiveMobileTab('keypad');
                      }}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                        loginMode === 'master'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Master Store PIN
                    </button>
                  </div>

                  {loginMode === 'master' ? (
                    <div className="bg-purple-950/30 border border-purple-800/40 rounded-2xl p-3.5 space-y-2.5 text-xs text-purple-200">
                      <div className="font-bold flex items-center gap-1.5 text-purple-300">
                        <Lock className="w-4 h-4 text-purple-400" />
                        Store Master Passcode
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        For store managers and owners only. Enter the active store master passcode from Store Settings on the numeric keypad to unlock this terminal.
                      </p>
                      {Boolean(authenticatedOwnerEmail) && (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg('');
                            setPinInput('');
                            onLoginSuccess(resolveAdminLoginUser());
                          }}
                          className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition cursor-pointer"
                        >
                          Unlock as Verified Owner ({authenticatedOwnerEmail})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveMobileTab('keypad')}
                        className="md:hidden w-full py-2 bg-purple-600 text-white font-bold rounded-xl text-xs mt-2 cursor-pointer"
                      >
                        Proceed to Master PIN Keypad →
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Quick Store Administrator Access Card */}
                      {(() => {
                        const adminAcc =
                          users.find((u) => hasRole(u, 'Admin')) ||
                          users.find((u) => u.id === 'usr-1') ||
                          users.find((u) => u.email?.toLowerCase().includes('admin')) ||
                          users[0];
                        const isAdminSelected = selectedUser?.id === adminAcc?.id;
                        return (
                          <div className="mb-3 bg-gradient-to-r from-rose-950/60 to-purple-950/50 border border-rose-800/60 rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-sm">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center justify-center shrink-0">
                                <ShieldAlert className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-rose-100 truncate">
                                  Store Administrator
                                </div>
                                <div className="text-[11px] text-rose-200/80 truncate">
                                  {adminAcc ? adminAcc.name : 'Store Owner'} · Full Access
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (adminAcc) {
                                  handleSelectUser(adminAcc);
                                }
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition shadow cursor-pointer ${
                                isAdminSelected
                                  ? 'bg-rose-500 text-white ring-2 ring-rose-400'
                                  : 'bg-rose-600 hover:bg-rose-500 text-white'
                              }`}
                            >
                              {isAdminSelected ? 'Selected' : 'Sign in as Admin'}
                            </button>
                          </div>
                        );
                      })()}

                      <div className="mb-2 flex items-center justify-between text-xs text-slate-400 font-semibold uppercase tracking-wider">
                        <span>Select Your Account</span>
                        <span className="text-[10px] text-sky-400 font-mono">
                          {filteredUsers.length} of {users.length} Staff
                        </span>
                      </div>

                      {/* Quick Search Bar */}
                      <div className="relative mb-2">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Search by name, @username, or role..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 transition"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {/* Role Filter Chips */}
                      <div className="flex items-center gap-1 overflow-x-auto pb-1 mb-2 text-[10px] no-scrollbar">
                        {[
                          'all',
                          'Admin',
                          'Manager',
                          'Cashier',
                          'Inventory Staff',
                          'Sales Role',
                          'Stock Ins Role',
                          'Stock Setup Role',
                          'Expenses Role',
                        ].map((role) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => setRoleFilter(role)}
                            className={`px-2 py-0.5 rounded-lg border whitespace-nowrap transition cursor-pointer ${
                              roleFilter === role
                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 font-bold'
                                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                            }`}
                          >
                            {role === 'all' ? 'All Roles' : role}
                          </button>
                        ))}
                      </div>

                      {/* Compact staff list cards (single deduplicated role badge, no permission pill walls) */}
                      <div className="space-y-1.5 max-h-[340px] sm:max-h-[360px] md:max-h-[340px] overflow-y-auto pr-0.5">
                        {filteredUsers.length === 0 ? (
                          <div className="text-center py-6 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl p-3">
                            <p className="text-xs text-slate-400">No workers match "{searchQuery}"</p>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setRoleFilter('all');
                              }}
                              className="text-[11px] text-sky-400 hover:underline mt-1 cursor-pointer"
                            >
                              Clear filters
                            </button>
                          </div>
                        ) : (
                          filteredUsers.map((u) => {
                            const isSelected = selectedUser?.id === u.id;
                            const primaryRole = getPrimaryRole(u);
                            const hasFingerprint =
                              biometricUnlockEnabled &&
                              (isUserBiometricEnrolled(u.id) || Boolean(u.biometricEnrolled));
                            return (
                              <div
                                key={u.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => handleSelectUser(u)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleSelectUser(u);
                                  }
                                }}
                                className={`w-full min-h-[56px] text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between gap-2.5 cursor-pointer ${
                                  isSelected
                                    ? 'bg-slate-800 border-sky-500 text-white shadow-sm'
                                    : 'bg-slate-900/70 border-slate-800 text-slate-200 hover:bg-slate-800/70 hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div
                                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                                      isSelected
                                        ? 'bg-sky-500 text-slate-950'
                                        : 'bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    {getUserInitials(u.name)}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline gap-1.5 min-w-0">
                                      <span className="font-bold text-xs sm:text-[13px] text-slate-100 leading-tight truncate">
                                        {u.name}
                                      </span>
                                      {u.username && (
                                        <span className="text-[11px] font-mono text-slate-400 truncate shrink-0">
                                          @{u.username}
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 flex items-center">
                                      <span
                                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-none whitespace-nowrap ${
                                          roleBadges[primaryRole.key] ||
                                          'bg-slate-800 text-slate-300 border-slate-700'
                                        }`}
                                      >
                                        {primaryRole.label}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {hasFingerprint && (
                                    <button
                                      type="button"
                                      aria-label={`Fingerprint login as ${u.name}`}
                                      title={`Fingerprint login as ${u.name}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedUser(u);
                                        setShowBiometricModal(true);
                                      }}
                                      className="w-8 h-8 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center transition cursor-pointer"
                                    >
                                      <Fingerprint className="w-4 h-4" />
                                    </button>
                                  )}
                                  {isSelected ? (
                                    <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Forgot PIN & Recovery Action Button */}
                <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecoveryView(true);
                      setIsRecoveryVerified(false);
                      setRecoveryIdentifier('');
                      setRecoveryError('');
                    }}
                    className="w-full py-1.5 px-3 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Forgot PIN? / Reset</span>
                  </button>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span className="flex items-center gap-1 text-slate-400">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Role Security
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Locked
                    </span>
                  </div>
                </div>
              </div>

              {/* RIGHT PANEL: COMPACT ZERO-SCROLL PIN PAD */}
              <div
                className={`md:col-span-7 px-3.5 py-3 sm:p-5 flex-col justify-between items-center text-center overflow-y-auto ${
                  activeMobileTab === 'keypad' ? 'flex' : 'hidden md:flex'
                }`}
              >
                <div className="w-full max-w-[300px] sm:max-w-[320px] space-y-2.5">
                  {/* Compact Identity Header (Avatar + Name + 1 Role badge + Switch Staff) */}
                  {loginMode === 'master' ? (
                    <div className="flex items-center justify-between gap-2.5 bg-slate-950/80 border border-purple-500/35 rounded-2xl px-3 py-2 text-left">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-purple-950/80 border border-purple-500/40 text-purple-300 flex items-center justify-center shrink-0">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-100 leading-tight truncate">
                            Master Store PIN
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            Store owner passcode
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginMode('staff');
                          setPinInput('');
                          setErrorMsg('');
                          setActiveMobileTab('workers');
                        }}
                        className="text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Switch Staff
                      </button>
                    </div>
                  ) : selectedUser ? (
                    (() => {
                      const primaryRole = getPrimaryRole(selectedUser);
                      return (
                        <div className="flex items-center justify-between gap-2.5 bg-slate-950/80 border border-slate-800 rounded-2xl px-3 py-2 text-left">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                              {getUserInitials(selectedUser.name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-bold text-slate-100 leading-tight truncate">
                                {selectedUser.name}
                              </div>
                              <div className="mt-1 flex items-center">
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold leading-none whitespace-nowrap ${
                                    roleBadges[primaryRole.key] ||
                                    'bg-slate-800 text-slate-300 border-slate-700'
                                  }`}
                                >
                                  {primaryRole.label}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPinInput('');
                              setErrorMsg('');
                              setActiveMobileTab('workers');
                            }}
                            className="text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Switch Staff
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="flex items-center justify-between gap-2.5 bg-slate-950/80 border border-dashed border-slate-800 rounded-2xl px-3 py-2 text-left">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                          <UserIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-100 leading-tight truncate">
                            Select Your Account
                          </div>
                          <div className="text-[11px] text-amber-400 truncate">
                            Pick a staff name to continue
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveMobileTab('workers')}
                        className="md:hidden text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Staff List
                      </button>
                    </div>
                  )}

                  {/* Main Input Area */}
                  {!selectedUser && loginMode === 'staff' ? (
                    <div className="py-5 px-4 bg-slate-950/70 border border-dashed border-slate-800 rounded-2xl text-center space-y-3">
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Choose your name from the staff list{biometricUnlockEnabled ? ', or use fingerprint unlock below.' : '.'}
                      </p>
                      {biometricUnlockEnabled && (
                        <button
                          type="button"
                          onClick={() => setShowBiometricModal(true)}
                          className="w-full h-10 px-3 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <Fingerprint className="w-4 h-4 text-emerald-400" />
                          <span>Log In with Fingerprint</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveMobileTab('workers')}
                        className="md:hidden w-full h-10 px-4 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-xl text-xs transition cursor-pointer"
                      >
                        Open Staff List
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedUser && loginMode === 'staff' && biometricUnlockEnabled && (
                        <button
                          type="button"
                          onClick={() => setShowBiometricModal(true)}
                          className="w-full h-10 px-3 bg-emerald-950/50 hover:bg-emerald-900/50 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer active:scale-[0.99]"
                        >
                          <Fingerprint className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="truncate">Log In with Fingerprint</span>
                        </button>
                      )}

                      {showPasswordTextField ? (
                        <div className="relative">
                          <input
                            type={showPinText ? 'text' : 'password'}
                            value={pinInput}
                            onChange={(e) => {
                              setPinInput(e.target.value);
                              setErrorMsg('');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && pinInput) {
                                e.preventDefault();
                                if (loginMode === 'master') verifyMasterPin(pinInput);
                                else if (selectedUser) verifyPin(pinInput, selectedUser);
                              }
                            }}
                            placeholder="Enter Password or PIN"
                            className="w-full bg-slate-950 border-2 border-sky-500/70 rounded-xl pl-3.5 pr-10 py-2.5 text-sm font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => setShowPinText(!showPinText)}
                            aria-label={showPinText ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {showPinText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      ) : (
                        <div className="flex justify-center items-center gap-2.5 py-0.5">
                          {Array.from({
                            length: Math.max(
                              4,
                              Math.min(
                                8,
                                loginMode === 'master'
                                  ? ((masterPin || '').trim().length || 4)
                                  : (selectedUser?.pin?.length || 4)
                              )
                            ),
                          }).map((_, idx) => {
                            const isFilled = pinInput.length > idx;
                            return (
                              <div
                                key={idx}
                                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border-2 flex items-center justify-center text-lg font-mono tabular-nums font-bold transition-colors ${
                                  isFilled
                                    ? loginMode === 'master'
                                      ? 'border-purple-500 bg-purple-950/60 text-purple-200'
                                      : 'border-sky-500 bg-sky-950/60 text-sky-200'
                                    : 'border-slate-800 bg-slate-950 text-slate-600'
                                }`}
                              >
                                {isFilled ? (showPinText ? pinInput[idx] : '●') : ''}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Single-line toggles: Show Digits · Type Password */}
                      <div className="flex items-center justify-center gap-3 text-[11px]">
                        {!showPasswordTextField && (
                          <button
                            type="button"
                            onClick={() => setShowPinText(!showPinText)}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 transition cursor-pointer whitespace-nowrap"
                          >
                            {showPinText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showPinText ? 'Hide Digits' : 'Show Digits'}</span>
                          </button>
                        )}
                        {!showPasswordTextField && !requiresTextPassword && (
                          <span className="text-slate-700" aria-hidden="true">·</span>
                        )}
                        {!requiresTextPassword && (
                          <button
                            type="button"
                            onClick={() => {
                              setUseKeyboardInput((v) => !v);
                              setErrorMsg('');
                            }}
                            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 transition cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>{useKeyboardInput ? 'Use Keypad' : 'Type Password'}</span>
                          </button>
                        )}
                      </div>

                      {/* Error Banner (only when invalid) */}
                      {errorMsg && (
                        <div className="bg-rose-950/80 border border-rose-800 text-rose-200 text-[11px] font-medium px-3 py-1.5 rounded-xl flex items-center justify-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                          <span className="text-left leading-snug">{errorMsg}</span>
                        </div>
                      )}

                      {/* Numeric Keypad Grid (48px mobile touch targets, zero scroll) */}
                      {!showPasswordTextField && (
                        <div className="grid grid-cols-3 gap-2 pt-0.5">
                          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                            <button
                              key={digit}
                              type="button"
                              onClick={() => handleKeyPress(digit)}
                              className="h-12 bg-slate-800/85 hover:bg-slate-700 active:bg-sky-600 text-slate-100 font-mono tabular-nums font-bold text-xl rounded-xl border border-slate-700/80 transition active:scale-[0.97] flex items-center justify-center cursor-pointer select-none"
                            >
                              {digit}
                            </button>
                          ))}

                          <button
                            type="button"
                            onClick={handleClear}
                            className="h-12 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-rose-400 font-bold text-[11px] tracking-wide rounded-xl border border-slate-800 transition active:scale-[0.97] flex items-center justify-center cursor-pointer select-none"
                          >
                            CLEAR
                          </button>

                          <button
                            type="button"
                            onClick={() => handleKeyPress('0')}
                            className="h-12 bg-slate-800/85 hover:bg-slate-700 active:bg-sky-600 text-slate-100 font-mono tabular-nums font-bold text-xl rounded-xl border border-slate-700/80 transition active:scale-[0.97] flex items-center justify-center cursor-pointer select-none"
                          >
                            0
                          </button>

                          <button
                            type="button"
                            onClick={handleBackspace}
                            aria-label="Backspace"
                            className="h-12 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-amber-400 font-bold text-xs rounded-xl border border-slate-800 transition active:scale-[0.97] flex items-center justify-center cursor-pointer select-none"
                          >
                            <Delete className="w-5 h-5" />
                          </button>
                        </div>
                      )}

                      {/* Primary Unlock Button */}
                      <button
                        type="button"
                        onClick={() => {
                          if (loginMode === 'master') {
                            verifyMasterPin(pinInput);
                          } else if (selectedUser) {
                            verifyPin(pinInput, selectedUser);
                          } else {
                            setErrorMsg('Please select your staff account from the list first.');
                          }
                        }}
                        disabled={!pinInput}
                        className={`w-full h-10 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition shadow-sm ${
                          pinInput
                            ? loginMode === 'master'
                              ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer active:scale-[0.99]'
                              : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer active:scale-[0.99]'
                            : 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Unlock / Sign In</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Compact Footer Controls */}
                <div className="mt-2.5 w-full max-w-[300px] sm:max-w-[320px] flex items-center justify-between text-[11px] pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecoveryView(true);
                      setIsRecoveryVerified(false);
                      setRecoveryIdentifier('');
                      setRecoveryError('');
                    }}
                    className="text-amber-400/90 hover:text-amber-300 transition flex items-center gap-1 underline cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>Forgot PIN? / Reset</span>
                  </button>

                  {onClose && !isMandatory && (
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-slate-400 hover:text-white transition underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {showBiometricModal && (
        <BiometricScannerModal
          isOpen={showBiometricModal}
          onClose={() => setShowBiometricModal(false)}
          targetUser={selectedUser}
          users={users}
          onAuthenticated={handleBiometricSuccess}
        />
      )}
    </div>
  );
};
