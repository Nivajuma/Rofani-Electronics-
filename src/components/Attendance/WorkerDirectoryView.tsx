import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Sparkles,
  Copy,
  Check,
  Eye,
  EyeOff,
  Printer,
  Trash2,
  Edit2,
  X,
  Search,
  Filter,
  Phone,
  Building,
  Mail,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Percent,
  Calendar,
  Layers,
  CreditCard,
  Award,
  RefreshCw,
  Clock,
  Plus,
  Fingerprint,
  Share2,
  MessageCircle,
  Link2,
  Save
} from 'lucide-react';
import { User, Role, Transaction, AttendanceRecord, WorkerLoan } from '../../types';
import {
  enrollUserBiometric,
  unenrollUserBiometric,
  isUserBiometricEnrolled,
} from '../../utils/biometricAuth';
import {
  DEFAULT_ROLE_WORKER_PERMISSIONS,
  DEFAULT_FINANCIAL_PERMISSIONS,
  applyRoleToWorker,
  hasRole,
  getUserRoles,
  getCombinedPermissionsForRoles,
  getWorkerPermissions,
  getWorkerFinancialPermissions,
  syncLegacyPermissionsWithFinancial,
  formatRoleDisplayLabel,
  isProtectedOwnerAccount,
} from '../../utils/permissions';
import { AssignedRolesPermissionsSection } from '../Auth/AssignedRolesPermissionsSection';
import { FinancialPermissionsEditor } from '../Auth/FinancialPermissionsEditor';
import { useCurrency } from '../../utils/currency';
import { findDuplicateWorker } from '../../utils/deduplicate';
import {
  buildWorkerInviteUrl,
  buildWorkerInviteWhatsAppHref,
} from '../../utils/staffInvite';
import { syncAllWorkersToCloudAccess } from '../../lib/cloudSync';
import { isClientDemoScope, isUnauthenticatedScope } from '../../utils/tenantScope';

interface WorkerDirectoryViewProps {
  allUsers: User[];
  currentUser: User;
  onAddUser?: (newUser: User) => void;
  onUpdateUser?: (updatedUser: User) => void;
  onDeleteUser?: (userId: string) => void;
  onOpenStaffModal?: () => void;
  transactions?: Transaction[];
  attendanceRecords?: AttendanceRecord[];
  workerLoans?: WorkerLoan[];
  storeName?: string;
  activeStoreId?: string;
}

export const WorkerDirectoryView: React.FC<WorkerDirectoryViewProps> = ({
  allUsers,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onOpenStaffModal,
  transactions = [],
  attendanceRecords = [],
  workerLoans = [],
  storeName = 'Rofani Shop',
  activeStoreId = '',
}) => {
  const { formatMoney } = useCurrency();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTargetUser, setDeleteTargetUser] = useState<User | null>(null);
  const [printedUser, setPrintedUser] = useState<User | null>(null);

  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);
  const [copiedInviteWorkerId, setCopiedInviteWorkerId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const cleanActiveStoreId = (activeStoreId || '').trim();
  const canShareWorkerInvite =
    Boolean(cleanActiveStoreId) &&
    !isClientDemoScope(cleanActiveStoreId) &&
    !isUnauthenticatedScope(cleanActiveStoreId);
  const cleanStoreName = (storeName || 'Rofani Shop').trim() || 'Rofani Shop';

  const handleCopySpecificWorkerInvite = (worker: User) => {
    if (!canShareWorkerInvite) return;
    const url = buildWorkerInviteUrl({
      storeId: cleanActiveStoreId,
      storeName: cleanStoreName,
      workerId: worker.id,
    });
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopiedInviteWorkerId(worker.id);
    setTimeout(() => setCopiedInviteWorkerId(null), 2400);
    showToast(`Copied staff login link for ${worker.name}. Share it so they join ${cleanStoreName} directly!`, 'success');
  };

  // New Worker Form State
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [accountType, setAccountType] = useState('Cashier');
  const [role, setRole] = useState<Role>('Cashier');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [department, setDepartment] = useState('');
  const [pin, setPin] = useState(generateRandomPin());
  const [showFormPin, setShowFormPin] = useState(true);
  const [commissionRate, setCommissionRate] = useState<number>(5);
  const [notes, setNotes] = useState('');

  function generateRandomPin(): string {
    const min = 1000;
    const max = 9999;
    return Math.floor(Math.random() * (max - min + 1) + min).toString();
  }

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const togglePinVisibility = (userId: string) => {
    const targetUser = allUsers.find((u) => u.id === userId);
    if (targetUser && hasRole(targetUser, 'Admin') && !hasRole(currentUser, 'Admin')) {
      showToast("Security Notice: Only Store Administrators can reveal an Administrator's PIN.", 'error');
      return;
    }
    setVisiblePins((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  };

  const handleCopyPin = (user: User) => {
    if (hasRole(user, 'Admin') && !hasRole(currentUser, 'Admin')) {
      showToast("Security Notice: Only Store Administrators can copy an Administrator's PIN.", 'error');
      return;
    }
    navigator.clipboard.writeText(user.pin);
    setCopiedPinId(user.id);
    showToast(`Copied security PIN for ${user.name}`, 'info');
    setTimeout(() => setCopiedPinId(null), 2000);
  };

  const handleRegenerateWorkerPin = (user: User) => {
    if (!onUpdateUser) return;
    const newPin = generateRandomPin();
    onUpdateUser({
      ...user,
      pin: newPin,
    });
    showToast(`Regenerated new PIN for ${user.name}`, 'success');
  };

  const handleToggleStatus = (user: User) => {
    if (!onUpdateUser) return;
    const newStatus = user.status === 'inactive' ? 'active' : 'inactive';
    onUpdateUser({
      ...user,
      status: newStatus,
    });
    showToast(`Worker ${user.name} is now ${newStatus.toUpperCase()}`, newStatus === 'active' ? 'success' : 'info');
  };

  const handleToggleWorkerBiometric = (user: User) => {
    if (!onUpdateUser) return;
    const isEnrolled = isUserBiometricEnrolled(user.id) || Boolean(user.biometricEnrolled);
    if (isEnrolled) {
      unenrollUserBiometric(user.id);
      onUpdateUser({
        ...user,
        biometricEnrolled: false,
      });
      showToast(`Biometric fingerprint disabled for ${user.name}`, 'info');
    } else {
      enrollUserBiometric(user, 'platform_fingerprint');
      onUpdateUser({
        ...user,
        biometricEnrolled: true,
        biometricEnrolledAt: new Date().toISOString(),
      });
      showToast(`Biometric fingerprint successfully enrolled for ${user.name}`, 'success');
    }
  };

  const handleOpenAdd = () => {
    setName('');
    setUsername('');
    setAccountType('Cashier');
    setRole('Cashier');
    setPhone('');
    setEmail('');
    setStatus('active');
    setDepartment('');
    setPin(generateRandomPin());
    setShowFormPin(true);
    setCommissionRate(5);
    setNotes('');
    setShowAddModal(true);
  };

  const duplicateAddWorkerMatch = useMemo(() => {
    if (!showAddModal) return null;
    if (!name.trim() && !phone.trim()) return null;
    return findDuplicateWorker({ name, phone }, allUsers);
  }, [showAddModal, name, phone, allUsers]);

  const duplicateEditWorkerMatch = useMemo(() => {
    if (!editingUser) return null;
    if (!editingUser.name?.trim() && !editingUser.phone?.trim()) return null;
    return findDuplicateWorker(
      { id: editingUser.id, name: editingUser.name, phone: editingUser.phone },
      allUsers,
      editingUser.id
    );
  }, [editingUser, allUsers]);

  const handleCreateWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Please enter worker full name.', 'error');
      return;
    }

    if (duplicateAddWorkerMatch) {
      showToast(
        `Blocked duplicate: "${duplicateAddWorkerMatch.existingRecord.name}" already exists (${duplicateAddWorkerMatch.matchReason}).`,
        'error'
      );
      return;
    }

    const trimmedPin = pin.trim();
    if (!trimmedPin || trimmedPin.length < 4) {
      showToast('PIN must be at least 4 digits.', 'error');
      return;
    }

    const duplicatePin = allUsers.find((u) => String(u.pin || '').trim() === trimmedPin);
    if (duplicatePin) {
      showToast(`PIN "${trimmedPin}" is already used by ${duplicatePin.name}. Choose a unique PIN.`, 'error');
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail) {
      const duplicateEmail = allUsers.find(
        (u) => String(u.email || '').trim().toLowerCase() === trimmedEmail.toLowerCase()
      );
      if (duplicateEmail) {
        showToast(`Email "${trimmedEmail}" is already assigned to ${duplicateEmail.name}.`, 'error');
        return;
      }
    }

    const derivedUsername =
      username.trim() ||
      name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: name.trim(),
      username: derivedUsername || undefined,
      accountType: accountType.trim() || role,
      role,
      roles: [role],
      assignedRoles: [role],
      phone: phone.trim() || undefined,
      email: trimmedEmail,
      status,
      isActive: status === 'active',
      department: department.trim() || undefined,
      hireDate: new Date().toISOString().slice(0, 10),
      pin: trimmedPin,
      commissionRate: Number(commissionRate) || 0,
      notes: notes.trim() || undefined,
      permissions: { ...DEFAULT_ROLE_WORKER_PERMISSIONS[role] },
      financialPermissions: { ...DEFAULT_FINANCIAL_PERMISSIONS },
      updatedAt: new Date().toISOString(),
    };

    if (onAddUser) {
      onAddUser(newUser);
    }
    setShowAddModal(false);
    showToast(`Worker saved — "${newUser.name}" (${newUser.role}) added!`, 'success');
  };

  const handleSaveEditWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editingUser.name.trim()) return;

    if (duplicateEditWorkerMatch) {
      showToast(
        `Blocked duplicate: "${duplicateEditWorkerMatch.existingRecord.name}" already exists (${duplicateEditWorkerMatch.matchReason}).`,
        'error'
      );
      return;
    }

    const trimmedPin = String(editingUser.pin || '').trim();
    if (!/^\d{4,6}$/.test(trimmedPin)) {
      showToast('Please enter a valid 4 to 6 digit numeric PIN for this worker.', 'error');
      return;
    }

    const duplicatePin = allUsers.find(
      (u) => u.id !== editingUser.id && String(u.pin || '').trim() === trimmedPin
    );
    if (duplicatePin) {
      showToast(`PIN "${trimmedPin}" is already used by ${duplicatePin.name}. Choose a unique PIN.`, 'error');
      return;
    }

    const trimmedEmail = String(editingUser.email || '').trim();
    if (trimmedEmail) {
      const duplicateEmail = allUsers.find(
        (u) =>
          u.id !== editingUser.id &&
          String(u.email || '').trim().toLowerCase() === trimmedEmail.toLowerCase()
      );
      if (duplicateEmail) {
        showToast(`Email "${trimmedEmail}" is already assigned to ${duplicateEmail.name}.`, 'error');
        return;
      }
    }

    const resolvedStatus: 'active' | 'inactive' =
      editingUser.status === 'inactive' ? 'inactive' : 'active';
    const finalizedUser: User = {
      ...editingUser,
      name: editingUser.name.trim(),
      email: trimmedEmail,
      pin: trimmedPin,
      status: resolvedStatus,
      isActive: resolvedStatus === 'active',
      updatedAt: new Date().toISOString(),
    };

    if (onUpdateUser) {
      onUpdateUser(finalizedUser);
    }
    showToast(`Worker saved — Updated profile for ${finalizedUser.name}`, 'success');
    setEditingUser(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteTargetUser) return;

    if (allUsers.length <= 1) {
      showToast('Cannot delete the only remaining worker in the system.', 'error');
      setDeleteTargetUser(null);
      return;
    }

    const adminCount = allUsers.filter((u) => u.role === 'Admin').length;
    if (deleteTargetUser.role === 'Admin' && adminCount <= 1) {
      showToast('Cannot delete the last remaining Admin. Assign another Admin first.', 'error');
      setDeleteTargetUser(null);
      return;
    }

    const targetName = deleteTargetUser.name;
    if (onDeleteUser) {
      onDeleteUser(deleteTargetUser.id);
    }
    setDeleteTargetUser(null);
    showToast(`Worker account "${targetName}" has been deleted.`, 'info');
  };

  // Filtered workers list
  const filteredWorkers = useMemo(() => {
    return allUsers.filter((u) => {
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchName = u.name?.toLowerCase().includes(q);
        const matchUsername = u.username?.toLowerCase().includes(q);
        const matchAccountType = u.accountType?.toLowerCase().includes(q);
        const roles = getUserRoles(u);
        const matchRole = roles.some((r) => r.toLowerCase().includes(q));
        const matchEmail = u.email?.toLowerCase().includes(q);
        const matchPhone = u.phone?.toLowerCase().includes(q);
        const matchDept = u.department?.toLowerCase().includes(q);
        const matchPin = u.pin?.includes(q);
        if (!matchName && !matchUsername && !matchAccountType && !matchRole && !matchEmail && !matchPhone && !matchDept && !matchPin) {
          return false;
        }
      }

      if (selectedRoleFilter !== 'all' && !hasRole(u, selectedRoleFilter as Role)) {
        return false;
      }

      if (selectedStatusFilter !== 'all') {
        const userStatus = u.status || 'active';
        if (userStatus !== selectedStatusFilter) {
          return false;
        }
      }

      return true;
    });
  }, [allUsers, searchTerm, selectedRoleFilter, selectedStatusFilter]);

  // Today string
  const todayStr = new Date().toISOString().slice(0, 10);

  // Role badges
  const roleBadges: Record<string, { badge: string; border: string }> = {
    Admin: { badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40', border: 'border-rose-900/40' },
    Manager: { badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', border: 'border-amber-900/40' },
    Cashier: { badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40', border: 'border-sky-900/40' },
    'Inventory Staff': { badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', border: 'border-cyan-900/40' },
    'Sales Role': { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', border: 'border-emerald-900/40' },
    'Stock Ins Role': { badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40', border: 'border-teal-900/40' },
    'Stock Setup Role': { badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', border: 'border-indigo-900/40' },
    'Expenses Role': { badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40', border: 'border-orange-900/40' },
  };

  const getRoleBadge = (r: string) => {
    if (roleBadges[r]) return roleBadges[r];
    const lower = r.toLowerCase();
    if (lower.includes('sale') || lower.includes('customer') || lower.includes('order') || lower.includes('commission')) {
      return { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', border: 'border-emerald-900/40' };
    }
    if (lower.includes('stock in') || lower.includes('supplier') || lower.includes('supplies') || lower.includes('bad stock')) {
      return { badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40', border: 'border-teal-900/40' };
    }
    if (lower.includes('product') || lower.includes('offer') || lower.includes('balance') || lower.includes('out of stock')) {
      return { badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', border: 'border-indigo-900/40' };
    }
    if (lower.includes('expense')) {
      return { badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40', border: 'border-orange-900/40' };
    }
    return { badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40', border: 'border-purple-900/40' };
  };

  return (
    <div className="pt-4 space-y-6 min-w-0">
      {/* Floating High-Visibility Toast Alert */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[220] max-w-sm px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2.5 shadow-2xl backdrop-blur-md transition-all ${
            toastMessage.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/70 text-emerald-100'
              : toastMessage.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/70 text-rose-100'
              : 'bg-sky-950/95 border-sky-500/70 text-sky-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toastMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="text-slate-300 hover:text-white ml-2 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Banner & Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-3xl shadow-xl min-w-0">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="p-3 bg-purple-950/80 border border-purple-800 text-purple-300 rounded-2xl shadow-inner shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center flex-wrap gap-2 min-w-0">
              <h2 className="font-extrabold text-base sm:text-lg text-slate-100 leading-tight break-words">Worker Directory & Staff Roster</h2>
              <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs px-2.5 py-0.5 rounded-full font-mono font-bold shrink-0 whitespace-nowrap">
                {allUsers.length} Workers
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-snug">
              Manage shop employees, add new cashiers & managers, configure 4-digit PINs, and manage staff credentials
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={handleOpenAdd}
            className="bg-purple-600 hover:bg-purple-500 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs transition flex items-center gap-2 shadow-lg shadow-purple-600/25 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>+ Add New Worker</span>
          </button>

          {onOpenStaffModal && (
            <button
              onClick={onOpenStaffModal}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center gap-1.5 border border-slate-700 whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Full Staff PIN Manager</span>
            </button>
          )}
        </div>
      </div>

      {/* Overview Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-1 shadow-sm">
          <div className="text-[11px] text-slate-400 font-semibold uppercase flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>Total Staff</span>
          </div>
          <div className="text-2xl font-black text-slate-100">{allUsers.length}</div>
          <div className="text-[10px] text-emerald-400 font-semibold">
            {allUsers.filter((u) => (u.status || 'active') === 'active').length} Active Accounts
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-1 shadow-sm">
          <div className="text-[11px] text-slate-400 font-semibold uppercase flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Clocked In Today</span>
          </div>
          <div className="text-2xl font-black text-emerald-400">
            {attendanceRecords.filter((a) => a.date === todayStr && a.status === 'Present').length}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">Present at Shift</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-1 shadow-sm">
          <div className="text-[11px] text-slate-400 font-semibold uppercase flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-amber-400" />
            <span>Active Worker Loans</span>
          </div>
          <div className="text-2xl font-black text-amber-400">
            {workerLoans.filter((l) => l.status === 'Active').length}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">Advances Issued</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-1 shadow-sm">
          <div className="text-[11px] text-slate-400 font-semibold uppercase flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-purple-400" />
            <span>Cashiers & Managers</span>
          </div>
          <div className="text-2xl font-black text-purple-300">
            {allUsers.filter((u) => u.role === 'Cashier').length} / {allUsers.filter((u) => u.role === 'Manager' || u.role === 'Admin').length}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">POS / Management</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl min-w-0">
        <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2.5 flex-1 min-w-0 w-full">
          <div className="relative flex-1 min-w-0 w-full md:w-auto">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-sky-400" />
            <input
              type="text"
              placeholder="Search worker by name, role, email, phone, or PIN..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-7 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:flex items-center gap-2 w-full md:w-auto min-w-0">
            {/* Role Filter */}
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs min-w-0 overflow-hidden">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedRoleFilter}
                onChange={(e) => setSelectedRoleFilter(e.target.value)}
                className="bg-transparent text-slate-200 text-xs focus:outline-none cursor-pointer font-medium w-full min-w-0 truncate"
              >
                <option value="all" className="bg-slate-900 text-slate-200">All Roles</option>
                <option value="Sales Role" className="bg-slate-900 text-slate-200">Sales Role</option>
                <option value="Stock Ins Role" className="bg-slate-900 text-slate-200">Stock Ins Role</option>
                <option value="Stock Setup Role" className="bg-slate-900 text-slate-200">Stock Setup Role</option>
                <option value="Expenses Role" className="bg-slate-900 text-slate-200">Expenses Role</option>
                <option value="Cashier" className="bg-slate-900 text-slate-200">Cashier</option>
                <option value="Inventory Staff" className="bg-slate-900 text-slate-200">Inventory Staff</option>
                <option value="Manager" className="bg-slate-900 text-slate-200">Manager</option>
                <option value="Admin" className="bg-slate-900 text-slate-200">Admin</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs min-w-0 overflow-hidden">
              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="bg-transparent text-slate-200 text-xs focus:outline-none cursor-pointer font-medium w-full min-w-0 truncate"
              >
                <option value="all" className="bg-slate-900 text-slate-200">All Statuses</option>
                <option value="active" className="bg-slate-900 text-slate-200">Active</option>
                <option value="inactive" className="bg-slate-900 text-slate-200">Inactive</option>
              </select>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400 shrink-0">
          Showing <strong className="text-slate-200">{filteredWorkers.length}</strong> of {allUsers.length} workers
        </div>
      </div>

      {/* Workers Grid */}
      {filteredWorkers.length === 0 ? (
        <div className="text-center py-16 bg-slate-900 border border-dashed border-slate-800 rounded-3xl p-6 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <p className="text-base font-bold text-slate-200">No Workers Found</p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {searchTerm || selectedRoleFilter !== 'all' || selectedStatusFilter !== 'all'
              ? 'Try modifying your search keywords or clearing your role and status filters.'
              : 'Add your first shop worker to start assigning roles and terminal PINs.'}
          </p>
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl transition"
          >
            + Add Worker Now
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredWorkers.map((u) => {
            const isPinVisible = visiblePins[u.id];
            const isCopied = copiedPinId === u.id;
            const isCurrent = currentUser.id === u.id;
            const isInactive = u.status === 'inactive';
            const badgeConfig = roleBadges[u.role] || roleBadges.Cashier;

            // Today attendance
            const todayAttendance = attendanceRecords.find((a) => a.employeeId === u.id && a.date === todayStr);
            // Worker loans
            const loans = workerLoans.filter((l) => l.workerId === u.id && l.status === 'Active');
            const totalLoanBal = loans.reduce((sum, l) => sum + (l.balanceDue || 0), 0);

            return (
              <div
                key={u.id}
                className={`bg-slate-900 border ${badgeConfig.border} p-4 sm:p-5 rounded-3xl space-y-4 relative group hover:border-slate-700 transition shadow-md min-w-0 max-w-full overflow-hidden ${
                  isInactive ? 'opacity-70 bg-slate-900/60' : ''
                }`}
              >
                {/* Header Profile */}
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 min-w-0">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 flex items-center justify-center text-white font-black text-lg shadow border border-slate-700">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <div
                        className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-slate-900 ${
                          isInactive ? 'bg-slate-500' : 'bg-emerald-500'
                        }`}
                        title={isInactive ? 'Inactive' : 'Active'}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span className="font-extrabold text-slate-100 text-sm break-words">{u.name}</span>
                        {u.username && (
                          <span className="bg-slate-800 text-slate-300 border border-slate-700 text-[9px] font-mono px-1.5 py-0.2 rounded max-w-full truncate">
                            @{u.username}
                          </span>
                        )}
                        {u.accountType && (
                          <span className="bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[9px] font-semibold px-1.5 py-0.2 rounded max-w-full break-words whitespace-normal">
                            {u.accountType}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[9px] font-bold px-1.5 py-0.2 rounded font-mono whitespace-nowrap">
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 break-all mt-0.5">
                        {u.email}
                      </div>
                      {u.phone && (
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 break-all">
                          <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>{u.phone}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-start md:items-end gap-1 w-full md:w-auto md:max-w-[200px] min-w-0">
                    <div className="flex flex-wrap justify-start md:justify-end gap-1.5 max-w-full w-full">
                      {getUserRoles(u).slice(0, 4).map((r) => (
                        <span
                          key={r}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold max-w-full break-words whitespace-normal leading-snug ${
                            roleBadges[r]?.badge || badgeConfig.badge
                          }`}
                        >
                          {formatRoleDisplayLabel(r)}
                        </span>
                      ))}
                      {getUserRoles(u).length > 4 && (
                        <span className="px-1.5 py-0.5 rounded-lg border border-slate-700 bg-slate-800 text-[10px] font-mono font-bold text-slate-300 shrink-0">
                          +{getUserRoles(u).length - 4}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded self-start md:self-end ${
                        isInactive
                          ? 'bg-rose-950/60 text-rose-400 border border-rose-900/60'
                          : 'bg-emerald-950/60 text-emerald-400 border border-emerald-900/60'
                      }`}
                    >
                      {isInactive ? 'INACTIVE' : 'ACTIVE'}
                    </span>
                  </div>
                </div>

                {/* PIN and Security Box */}
                <div className="bg-slate-950 border border-slate-800/90 p-2.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="text-[11px] text-slate-400 font-semibold">Security PIN:</span>
                      <span className="font-mono font-black text-sm text-sky-300 tracking-wider">
                        {isPinVisible ? u.pin : '••••'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        title={isPinVisible ? 'Hide PIN' : 'Show PIN'}
                        onClick={() => togglePinVisibility(u.id)}
                        className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
                      >
                        {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        title="Copy Security PIN"
                        onClick={() => handleCopyPin(u)}
                        className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-sky-400 rounded-lg transition"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        title="Generate New Security PIN"
                        onClick={() => handleRegenerateWorkerPin(u)}
                        className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-amber-400 rounded-lg transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>

                      <button
                        title="Print Worker Credential Card"
                        onClick={() => setPrintedUser(u)}
                        className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-emerald-400 rounded-lg transition"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Fingerprint Biometric Row */}
                  <div className="pt-2 border-t border-slate-900 flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Fingerprint
                        className={`w-3.5 h-3.5 ${
                          isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      />
                      <span>Fingerprint:</span>
                      <span
                        className={`font-semibold ${
                          isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                          ? 'Enrolled'
                          : 'Not Enrolled'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleWorkerBiometric(u)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold transition cursor-pointer ${
                        isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                          ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      }`}
                    >
                      {isUserBiometricEnrolled(u.id) || u.biometricEnrolled ? 'Disable' : 'Enroll Fingerprint'}
                    </button>
                  </div>
                </div>

                {/* Badges / Stats Info */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-slate-950/60 border border-slate-800 p-2 rounded-xl">
                    <span className="text-slate-400 block text-[10px]">Commission Rate</span>
                    <span className="font-mono font-bold text-amber-300">{u.commissionRate ?? 5}% Sales Pay</span>
                  </div>

                  <div className="bg-slate-950/60 border border-slate-800 p-2 rounded-xl">
                    <span className="text-slate-400 block text-[10px]">Today's Shift</span>
                    <span
                      className={`font-semibold ${
                        todayAttendance
                          ? todayAttendance.status === 'Present'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {todayAttendance ? todayAttendance.status : 'Not Clocked In'}
                    </span>
                  </div>
                </div>

                {/* Active Loans Notice if any */}
                {totalLoanBal > 0 && (
                  <div className="bg-amber-950/40 border border-amber-900/40 px-3 py-1.5 rounded-xl text-[11px] text-amber-300 flex items-center justify-between">
                    <span>Active Loan Balance:</span>
                    <strong className="font-mono">{formatMoney(totalLoanBal)}</strong>
                  </div>
                )}

                {/* Redesigned Scannable Assigned Roles & Permissions */}
                {hasRole(currentUser, 'Admin') && !isProtectedOwnerAccount(u) && (
                  <FinancialPermissionsEditor
                    compact
                    value={getWorkerFinancialPermissions(u)}
                    onChange={(nextFp) => {
                      if (!onUpdateUser) return;
                      const nextPerms = syncLegacyPermissionsWithFinancial(
                        getWorkerPermissions(u),
                        nextFp
                      );
                      onUpdateUser({
                        ...u,
                        financialPermissions: nextFp,
                        canViewPreviousSales: Boolean(nextFp.canViewPreviousSales),
                        canViewAccountBalance: Boolean(nextFp.canViewAccountBalance),
                        canViewTotalRevenue: Boolean(nextFp.canViewTotalRevenue),
                        canViewAllReports: Boolean(nextFp.canViewAllReports),
                        canViewDateRanges: Boolean(nextFp.canViewDateRanges),
                        canExportReports: Boolean(nextFp.canExportReports),
                        canViewCreditCustomers: Boolean(nextFp.canViewCreditCustomers),
                        canViewSupplierBills: Boolean(nextFp.canViewSupplierBills),
                        canDeleteSupplierBills: Boolean(nextFp.canDeleteSupplierBills),
                        canViewSupplierBalances: Boolean(nextFp.canViewSupplierBalances),
                        canCreatePurchaseOrders: Boolean(nextFp.canCreatePurchaseOrders),
                        canRecordSupplierPayments: Boolean(nextFp.canRecordSupplierPayments),
                        canBulkImportProducts: Boolean(nextFp.canBulkImportProducts),
                        canQuickRestock: Boolean(nextFp.canQuickRestock),
                        canApplyDiscounts: Boolean(nextFp.canApplyDiscounts),
                        permissions: nextPerms,
                      });
                    }}
                    onNotify={(msg) => showToast(msg, 'info')}
                  />
                )}

                <AssignedRolesPermissionsSection
                  compact
                  roles={getUserRoles(u)}
                  permissions={getWorkerPermissions(u)}
                  primaryRole={u.role}
                  isOwnerProtected={isProtectedOwnerAccount(u)}
                  canAssignAdmin={hasRole(currentUser, 'Admin')}
                  onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
                    if (!onUpdateUser) return;
                    const prevCanAddExpenses = Boolean(u.permissions?.canAddExpenses);
                    const nextCanAddExpenses = Boolean(nextPerms?.canAddExpenses);
                    const currentFp = getWorkerFinancialPermissions(u);
                    const nextFp =
                      !isProtectedOwnerAccount(u) && nextCanAddExpenses !== prevCanAddExpenses
                        ? {
                            ...currentFp,
                            canAddDailyExpense: nextCanAddExpenses,
                            canManageExpenses: Boolean(
                              nextCanAddExpenses ||
                                currentFp.canViewOwnExpenses ||
                                currentFp.canViewAllExpenses ||
                                currentFp.canEditOrDeleteExpenses
                            ),
                          }
                        : currentFp;
                    onUpdateUser({
                      ...u,
                      role: primaryRole,
                      roles: nextRoles,
                      assignedRoles: nextRoles,
                      permissions: syncLegacyPermissionsWithFinancial(nextPerms, nextFp),
                      financialPermissions: nextFp,
                      canViewPreviousSales: Boolean(nextFp.canViewPreviousSales),
                      canViewAccountBalance: Boolean(nextFp.canViewAccountBalance),
                      canViewTotalRevenue: Boolean(nextFp.canViewTotalRevenue),
                      canViewAllReports: Boolean(nextFp.canViewAllReports),
                      canViewDateRanges: Boolean(nextFp.canViewDateRanges),
                      canExportReports: Boolean(nextFp.canExportReports),
                      canViewCreditCustomers: Boolean(nextFp.canViewCreditCustomers),
                      canViewSupplierBills: Boolean(nextFp.canViewSupplierBills),
                      canDeleteSupplierBills: Boolean(nextFp.canDeleteSupplierBills),
                      canViewSupplierBalances: Boolean(nextFp.canViewSupplierBalances),
                      canCreatePurchaseOrders: Boolean(nextFp.canCreatePurchaseOrders),
                      canRecordSupplierPayments: Boolean(nextFp.canRecordSupplierPayments),
                      canBulkImportProducts: Boolean(nextFp.canBulkImportProducts),
                      canQuickRestock: Boolean(nextFp.canQuickRestock),
                      canApplyDiscounts: Boolean(nextFp.canApplyDiscounts),
                    });
                  }}
                  onNotify={(msg, type) => showToast(msg, type || 'info')}
                />

                {/* Direct Worker Access Link Bar */}
                {canShareWorkerInvite && !isInactive && (
                  <div className="bg-slate-950/75 border border-sky-500/25 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0">
                    <div className="flex items-center gap-1.5 text-sky-300 font-semibold min-w-0">
                      <Link2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                      <span className="truncate">Staff Access Link</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopySpecificWorkerInvite(u)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        {copiedInviteWorkerId === u.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-300">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-sky-400" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <a
                        href={buildWorkerInviteWhatsAppHref({
                          storeName: cleanStoreName,
                          inviteUrl: buildWorkerInviteUrl({
                            storeId: cleanActiveStoreId,
                            storeName: cleanStoreName,
                            workerId: u.id,
                          }),
                          workerName: u.name,
                          workerPin: u.pin,
                          phone: u.phone,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {}}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-bold text-[10px] inline-flex items-center gap-1 transition"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* Worker Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(u)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition border whitespace-nowrap ${
                      isInactive
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-800 hover:bg-emerald-900'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    {isInactive ? 'Activate' : 'Deactivate'}
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingUser(u)}
                      className="px-3 py-1 bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-xl transition flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTargetUser(u)}
                      className="px-3 py-1 bg-slate-950 hover:bg-rose-950 text-slate-300 hover:text-rose-400 border border-slate-800 hover:border-rose-900 rounded-xl transition flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: ADD NEW WORKER */}
      {showAddModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="sticky top-0 z-20 shrink-0 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-purple-950 border border-purple-800 text-purple-300 rounded-xl">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-100 text-base">Add New Worker Account</h3>
                  <p className="text-[11px] text-slate-400">Enroll new staff member, set role &amp; independent terminal PIN</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWorker} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-3.5">
              {duplicateAddWorkerMatch && (
                <div className="bg-amber-950/75 border border-amber-500/60 rounded-2xl p-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-amber-200">
                        Existing worker found ({duplicateAddWorkerMatch.matchReason})
                      </p>
                      <p className="text-[11px] text-amber-100/90">
                        <span className="font-semibold text-white">{duplicateAddWorkerMatch.existingRecord.name}</span>
                        {' • '}Role: {duplicateAddWorkerMatch.existingRecord.role}
                        {duplicateAddWorkerMatch.existingRecord.phone ? ` • ${duplicateAddWorkerMatch.existingRecord.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddModal(false);
                      setEditingUser(duplicateAddWorkerMatch.existingRecord);
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                  >
                    Open Existing Worker
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Worker Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mary Wanjiku"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Worker Role *</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="Sales Role">Sales Role (POS, Customer Orders, Commission)</option>
                    <option value="Stock Ins Role">Stock Ins Role (Receiving, Supplies, Bad Stock)</option>
                    <option value="Stock Setup Role">Stock Setup Role (Products, Offers, Counts, Barcodes)</option>
                    <option value="Expenses Role">Expenses Role (Daily Business Expenditures)</option>
                    <option value="Cashier">Cashier (Standard POS Sales & Register)</option>
                    <option value="Storekeeper">Storekeeper (Stock &amp; Receiving)</option>
                    <option value="Inventory Staff">Inventory Staff (Stock & Receiving)</option>
                    <option value="Manager">Manager (Full Store Operations)</option>
                    <option value="Admin">Admin (Full System Access)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Account Type</label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="Cashier">Cashier</option>
                    <option value="Attendant">Attendant</option>
                    <option value="Sales Rep">Sales Rep</option>
                    <option value="Storekeeper">Storekeeper</option>
                    <option value="Manager">Manager</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Username (Sign-In ID)</label>
                  <input
                    type="text"
                    placeholder="e.g. mary.w"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Phone / Mobile</label>
                  <input
                    type="tel"
                    placeholder="e.g. +254 712 345 678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="e.g. mary@rofani.co.ke"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Account Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="active">Active (Can Log In)</option>
                    <option value="inactive">Inactive (Suspended / On Leave)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Department / Branch</label>
                  <input
                    type="text"
                    placeholder="e.g. Main Shop / POS Counter"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Daily Sales Commission Rate (% Pay on Sales)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  placeholder="0"
                  value={commissionRate === 0 || (commissionRate as any) === '0' || (commissionRate as any) === '' ? '' : commissionRate}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCommissionRate(val === '' ? ('' as any) : parseFloat(val));
                  }}
                  onBlur={(e) => {
                    const val = String(e.target.value).trim();
                    const num = parseFloat(val);
                    setCommissionRate(isNaN(num) || num <= 0 ? 0 : Math.min(100, num));
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Security PIN */}
              <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                    <span>Security 4-Digit PIN *</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setPin(generateRandomPin())}
                    className="text-purple-300 hover:text-purple-200 flex items-center gap-1 font-bold text-[10px] bg-purple-950 border border-purple-800 px-2.5 py-1 rounded-lg transition"
                  >
                    <Sparkles className="w-3 h-3 text-amber-400" /> Auto Generate PIN
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showFormPin ? 'text' : 'password'}
                    required
                    maxLength={6}
                    placeholder="1234"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sky-400 font-mono font-black text-lg text-center tracking-widest focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPin(!showFormPin)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showFormPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Administrative Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Assigned to morning shift"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                />
              </div>

              </div>

              <div className="shrink-0 sticky bottom-0 z-20 p-4 sm:p-5 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:text-white font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicateAddWorkerMatch)}
                  className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg shadow-purple-600/25 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Save Worker</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT WORKER */}
      {editingUser && (
        <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
          <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh]">
            <div className="sticky top-0 z-20 shrink-0 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-purple-950 border border-purple-800 text-purple-300 rounded-xl">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-100 text-base">Edit Worker Profile</h3>
                  <p className="text-[11px] text-slate-400">Update employee details, email, role &amp; independent PIN</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditWorker} className="flex flex-col flex-1 min-h-0 overflow-hidden text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-3.5">
              {duplicateEditWorkerMatch && (
                <div className="bg-amber-950/75 border border-amber-500/60 rounded-2xl p-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-amber-200">
                        Conflicts with existing worker ({duplicateEditWorkerMatch.matchReason})
                      </p>
                      <p className="text-[11px] text-amber-100/90">
                        <span className="font-semibold text-white">{duplicateEditWorkerMatch.existingRecord.name}</span>
                        {' • '}Role: {duplicateEditWorkerMatch.existingRecord.role}
                        {duplicateEditWorkerMatch.existingRecord.phone ? ` • ${duplicateEditWorkerMatch.existingRecord.phone}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingUser(duplicateEditWorkerMatch.existingRecord)}
                    className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                  >
                    Open Existing Worker
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Worker Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingUser.name}
                    onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Primary Role *</label>
                  <select
                    value={editingUser.role}
                    onChange={(e) => {
                      const newRole = e.target.value as Role;
                      const currentRoles = getUserRoles(editingUser);
                      const nextRoles = Array.from(new Set([newRole, ...currentRoles]));
                      const combined = getCombinedPermissionsForRoles(nextRoles);
                      setEditingUser({
                        ...editingUser,
                        role: newRole,
                        roles: nextRoles,
                        permissions: { ...combined, ...editingUser.permissions },
                      });
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="Sales Role">Sales Role (POS, Customer Orders, Commission)</option>
                    <option value="Stock Ins Role">Stock Ins Role (Receiving, Supplies, Bad Stock)</option>
                    <option value="Stock Setup Role">Stock Setup Role (Products, Offers, Counts, Barcodes)</option>
                    <option value="Expenses Role">Expenses Role (Daily Business Expenditures)</option>
                    <option value="Cashier">Cashier (Standard POS Sales & Register)</option>
                    <option value="Storekeeper">Storekeeper (Stock &amp; Receiving)</option>
                    <option value="Inventory Staff">Inventory Staff (Stock & Receiving)</option>
                    <option value="Manager">Manager (Full Store Operations)</option>
                    <option value="Admin">Admin (Full System Access)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Account Type</label>
                  <select
                    value={editingUser.accountType || editingUser.role || 'Cashier'}
                    onChange={(e) => setEditingUser({ ...editingUser, accountType: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="Cashier">Cashier</option>
                    <option value="Attendant">Attendant</option>
                    <option value="Sales Rep">Sales Rep</option>
                    <option value="Storekeeper">Storekeeper</option>
                    <option value="Manager">Manager</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Username (Sign-In ID)</label>
                  <input
                    type="text"
                    placeholder="e.g. mary.w"
                    value={editingUser.username || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, username: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Financial & Reports + Split Expense Controls (Owner Only) */}
                {hasRole(currentUser, 'Admin') && !isProtectedOwnerAccount(editingUser) && (
                  <div className="col-span-1 sm:col-span-2">
                    <FinancialPermissionsEditor
                      value={getWorkerFinancialPermissions(editingUser)}
                      onChange={(nextFp) => {
                        const nextPerms = syncLegacyPermissionsWithFinancial(
                          getWorkerPermissions(editingUser),
                          nextFp
                        );
                        setEditingUser({
                          ...editingUser,
                          financialPermissions: nextFp,
                          canViewPreviousSales: Boolean(nextFp.canViewPreviousSales),
                          canViewAccountBalance: Boolean(nextFp.canViewAccountBalance),
                          canViewTotalRevenue: Boolean(nextFp.canViewTotalRevenue),
                          canViewAllReports: Boolean(nextFp.canViewAllReports),
                          canViewDateRanges: Boolean(nextFp.canViewDateRanges),
                          canExportReports: Boolean(nextFp.canExportReports),
                          canViewCreditCustomers: Boolean(nextFp.canViewCreditCustomers),
                          canViewSupplierBills: Boolean(nextFp.canViewSupplierBills),
                          canDeleteSupplierBills: Boolean(nextFp.canDeleteSupplierBills),
                          canViewSupplierBalances: Boolean(nextFp.canViewSupplierBalances),
                          canCreatePurchaseOrders: Boolean(nextFp.canCreatePurchaseOrders),
                          canRecordSupplierPayments: Boolean(nextFp.canRecordSupplierPayments),
                          canBulkImportProducts: Boolean(nextFp.canBulkImportProducts),
                          canQuickRestock: Boolean(nextFp.canQuickRestock),
                          canApplyDiscounts: Boolean(nextFp.canApplyDiscounts),
                          permissions: nextPerms,
                        });
                      }}
                      onNotify={(msg) => showToast(msg, 'info')}
                    />
                  </div>
                )}

                {/* Redesigned Assigned Roles & Categorized Permissions */}
                <div className="col-span-1 sm:col-span-2">
                  <AssignedRolesPermissionsSection
                    roles={getUserRoles(editingUser)}
                    permissions={getWorkerPermissions(editingUser)}
                    primaryRole={editingUser.role}
                    isOwnerProtected={isProtectedOwnerAccount(editingUser)}
                    canAssignAdmin={hasRole(currentUser, 'Admin')}
                    onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
                      const prevCanAddExpenses = Boolean(editingUser.permissions?.canAddExpenses);
                      const nextCanAddExpenses = Boolean(nextPerms?.canAddExpenses);
                      const currentFp = getWorkerFinancialPermissions(editingUser);
                      const nextFp =
                        !isProtectedOwnerAccount(editingUser) && nextCanAddExpenses !== prevCanAddExpenses
                          ? {
                              ...currentFp,
                              canAddDailyExpense: nextCanAddExpenses,
                              canManageExpenses: Boolean(
                                nextCanAddExpenses ||
                                  currentFp.canViewOwnExpenses ||
                                  currentFp.canViewAllExpenses ||
                                  currentFp.canEditOrDeleteExpenses
                              ),
                            }
                          : currentFp;
                      setEditingUser({
                        ...editingUser,
                        role: primaryRole,
                        roles: nextRoles,
                        assignedRoles: nextRoles,
                        permissions: syncLegacyPermissionsWithFinancial(nextPerms, nextFp),
                        financialPermissions: nextFp,
                        canViewPreviousSales: Boolean(nextFp.canViewPreviousSales),
                        canViewAccountBalance: Boolean(nextFp.canViewAccountBalance),
                        canViewTotalRevenue: Boolean(nextFp.canViewTotalRevenue),
                        canViewAllReports: Boolean(nextFp.canViewAllReports),
                        canViewDateRanges: Boolean(nextFp.canViewDateRanges),
                        canExportReports: Boolean(nextFp.canExportReports),
                        canViewCreditCustomers: Boolean(nextFp.canViewCreditCustomers),
                        canViewSupplierBills: Boolean(nextFp.canViewSupplierBills),
                        canDeleteSupplierBills: Boolean(nextFp.canDeleteSupplierBills),
                        canViewSupplierBalances: Boolean(nextFp.canViewSupplierBalances),
                        canCreatePurchaseOrders: Boolean(nextFp.canCreatePurchaseOrders),
                        canRecordSupplierPayments: Boolean(nextFp.canRecordSupplierPayments),
                        canBulkImportProducts: Boolean(nextFp.canBulkImportProducts),
                        canQuickRestock: Boolean(nextFp.canQuickRestock),
                        canApplyDiscounts: Boolean(nextFp.canApplyDiscounts),
                      });
                    }}
                    onNotify={(msg, type) => showToast(msg, type || 'info')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Phone / Mobile</label>
                  <input
                    type="tel"
                    value={editingUser.phone || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                  <input
                    type="email"
                    value={editingUser.email || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Account Status</label>
                  <select
                    value={editingUser.status || 'active'}
                    onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 font-semibold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Department / Branch</label>
                  <input
                    type="text"
                    value={editingUser.department || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, department: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Daily Sales Commission Rate (% Pay)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  placeholder="0"
                  value={editingUser.commissionRate === 0 || (editingUser.commissionRate as any) === '0' || (editingUser.commissionRate as any) === '' ? '' : (editingUser.commissionRate ?? '')}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditingUser({ ...editingUser, commissionRate: val === '' ? ('' as any) : parseFloat(val) });
                  }}
                  onBlur={(e) => {
                    const val = String(editingUser.commissionRate ?? '').trim();
                    const num = parseFloat(val);
                    setEditingUser({ ...editingUser, commissionRate: isNaN(num) || num <= 0 ? 0 : Math.min(100, num) });
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                    <span>Security PIN</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditingUser({ ...editingUser, pin: generateRandomPin() })}
                    className="text-purple-300 hover:text-purple-200 flex items-center gap-1 font-bold text-[10px] bg-purple-950 border border-purple-800 px-2.5 py-1 rounded-lg transition"
                  >
                    <Sparkles className="w-3 h-3 text-amber-400" /> Generate New PIN
                  </button>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={editingUser.pin}
                  onChange={(e) => setEditingUser({ ...editingUser, pin: e.target.value.replace(/\D/g, '') })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sky-400 font-mono font-black text-lg text-center tracking-widest focus:outline-none focus:border-purple-500"
                />
              </div>
              </div>

              <div className="shrink-0 sticky bottom-0 z-20 p-4 sm:p-5 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-300 hover:text-white font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicateEditWorkerMatch)}
                  className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg shadow-purple-600/25 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION DIALOG */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="relative bg-slate-900 border border-rose-900/60 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden p-6 space-y-4 my-auto">
            <button
              type="button"
              onClick={() => setDeleteTargetUser(null)}
              className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              aria-label="Close delete worker dialog"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <div className="p-3 bg-rose-950 border border-rose-800 text-rose-400 rounded-2xl shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-100 text-base">Delete Worker Account</h3>
                <p className="text-xs text-rose-400 font-medium">Confirm Permanent Deletion</p>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Worker Name:</span>
                <strong className="text-slate-100 text-sm">{deleteTargetUser.name}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Role:</span>
                <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-bold ${roleBadges[deleteTargetUser.role]?.badge || ''}`}>
                  {deleteTargetUser.role}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Email:</span>
                <span className="text-slate-300 font-mono text-[11px]">{deleteTargetUser.email}</span>
              </div>
            </div>

            {allUsers.length <= 1 ? (
              <div className="bg-rose-950/60 border border-rose-800 p-3 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Cannot delete:</strong> This is the only worker account in the system.
                </span>
              </div>
            ) : deleteTargetUser.role === 'Admin' && allUsers.filter((u) => u.role === 'Admin').length <= 1 ? (
              <div className="bg-rose-950/60 border border-rose-800 p-3 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Cannot delete:</strong> {deleteTargetUser.name} is the last remaining Administrator.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-300">
                  Are you sure you want to permanently delete <strong>{deleteTargetUser.name}</strong>?
                </p>
                {currentUser.id === deleteTargetUser.id && (
                  <div className="bg-amber-950/60 border border-amber-800 p-3 rounded-xl text-xs text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Notice:</strong> You are currently logged in as this user. Deleting will automatically switch your session to another administrator.
                    </span>
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  Their access PIN will be revoked immediately. Previous sales transactions and shift history will remain intact for reporting.
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-800 text-slate-300 hover:text-white transition text-xs font-semibold"
              >
                Cancel
              </button>
              {allUsers.length > 1 && !(deleteTargetUser.role === 'Admin' && allUsers.filter((u) => u.role === 'Admin').length <= 1) && (
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold px-5 py-2 rounded-xl shadow-lg shadow-rose-600/25 transition text-xs flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Yes, Delete Worker</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PRINT CREDENTIAL CARD */}
      {printedUser && (
        <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-slate-100 font-bold text-sm">
                <Printer className="w-4 h-4 text-emerald-400" />
                <span>Worker Credential Slip</span>
              </div>
              <button onClick={() => setPrintedUser(null)} className="p-1 hover:bg-slate-800 text-slate-400 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white text-slate-900 p-5 rounded-2xl space-y-3 font-mono text-center shadow-inner border border-slate-200">
              <div className="border-b pb-2 border-slate-300">
                <div className="font-black text-sm uppercase tracking-wider text-slate-900">ROFANI RETAIL POS</div>
                <div className="text-[10px] text-slate-500 font-sans">STAFF TERMINAL ACCESS CARD</div>
              </div>

              <div className="space-y-1 text-xs py-1">
                <div className="text-[10px] text-slate-500 uppercase">Worker Name:</div>
                <div className="font-extrabold text-base text-slate-900">{printedUser.name}</div>

                <div className="text-[10px] text-slate-500 uppercase mt-2">Assigned Role:</div>
                <div className="font-bold text-xs uppercase text-sky-700 bg-sky-50 px-2 py-0.5 rounded w-fit mx-auto border border-sky-200">
                  {printedUser.role}
                </div>
              </div>

              <div className="bg-slate-100 border border-slate-300 p-3 rounded-xl my-2">
                <div className="text-[10px] text-slate-500 font-bold uppercase">Terminal Security PIN:</div>
                <div className="text-3xl font-black text-slate-900 tracking-widest mt-1 font-mono">{printedUser.pin}</div>
              </div>

              <div className="text-[9px] text-slate-500 italic pt-1">
                Keep this security PIN confidential. Do not share with unauthorized staff.
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPrintedUser(null)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white text-xs"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-4 py-1.5 rounded-xl text-xs flex items-center gap-1.5 shadow transition"
              >
                <Printer className="w-4 h-4" /> Print Credential Card
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
