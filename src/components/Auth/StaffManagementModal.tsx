import React, { useState, useMemo, useEffect } from 'react';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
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
  ShieldCheck,
  RefreshCw,
  Mail,
  Lock,
  Search,
  Filter,
  Phone,
  Building,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
  UserX,
  ShieldAlert,
  Percent,
  Calendar,
  Layers,
  ArrowLeft,
  ArrowRight,
  Sliders,
  CheckSquare,
  Square,
  Plus,
  Fingerprint,
  Save,
} from 'lucide-react';
import { User, Role, WorkerPermissions } from '../../types';
import {
  enrollUserBiometric,
  unenrollUserBiometric,
  isUserBiometricEnrolled,
} from '../../utils/biometricAuth';
import {
  canManageStaff,
  getWorkerPermissions,
  hasWorkerPermission,
  DEFAULT_ROLE_WORKER_PERMISSIONS,
  DEFAULT_EMPTY_PERMISSIONS,
  PERMISSION_DEFINITIONS,
  ALL_SELECTABLE_ROLES,
  applyRoleToWorker,
  toggleRoleCategoryOnWorker,
  hasRole,
  getUserRoles,
  setWorkerRoles,
  addRoleToWorker,
  removeRoleFromWorker,
  toggleRoleOnWorker,
  ALL_ROLES,
  getCombinedPermissionsForRoles,
  ALL_21_GRANULAR_ROLES,
  assignAll21RolesToWorker,
  PRIMARY_ROLES,
  formatRoleDisplayLabel,
  isProtectedOwnerAccount,
  getWorkerFinancialPermissions,
  syncLegacyPermissionsWithFinancial,
} from '../../utils/permissions';
import { FlexibleWorkerPermissionsModal } from './FlexibleWorkerPermissionsModal';
import { FlexibleRolesMatrixView } from './FlexibleRolesMatrixView';
import { AssignedRolesPermissionsSection } from './AssignedRolesPermissionsSection';
import { FinancialPermissionsEditor } from './FinancialPermissionsEditor';
import { findDuplicateWorker } from '../../utils/deduplicate';

interface StaffManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  onAddUser: (newUser: User) => void;
  onUpdateUser: (updatedUser: User) => void;
  onDeleteUser: (userId: string) => void;
  currentUser: User;
}

export const StaffManagementModal: React.FC<StaffManagementModalProps> = ({
  isOpen,
  onClose,
  users,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  currentUser,
}) => {
  const [searchTerm, setSearchTerm] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_staff_search', '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_staff_search', searchTerm);
  }, [searchTerm]);

  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_staff_role_filter', 'all', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_staff_role_filter', selectedRoleFilter);
  }, [selectedRoleFilter]);

  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_staff_status_filter', 'all', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_staff_status_filter', selectedStatusFilter);
  }, [selectedStatusFilter]);

  const [currentView, setCurrentView] = useState<'cards' | 'matrix'>(() =>
    safeGetJSON<'cards' | 'matrix'>('retail_pos_staff_view', 'cards', (val) => val === 'cards' || val === 'matrix')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_staff_view', currentView);
  }, [currentView]);
  const [adjustingPermissionsUser, setAdjustingPermissionsUser] = useState<User | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deleteTargetUser, setDeleteTargetUser] = useState<User | null>(null);
  const [printedUser, setPrintedUser] = useState<User | null>(null);

  // Visible PINs state map
  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [copiedPinId, setCopiedPinId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Supervisor PIN gate state when non-manager/non-admin attempts to open staff management
  const isDirectlyAuthorized = canManageStaff(currentUser);
  const [isSupervisorUnlocked, setIsSupervisorUnlocked] = useState(false);
  const [supervisorPinInput, setSupervisorPinInput] = useState('');
  const [supervisorError, setSupervisorError] = useState('');
  const [supervisorUser, setSupervisorUser] = useState<User | null>(null);

  const effectiveRole = supervisorUser
    ? supervisorUser.role
    : hasRole(currentUser, 'Admin')
    ? 'Admin'
    : currentUser.role;

  // Helper: Generate Random 4-Digit PIN
  function generateRandomPin(): string {
    const min = 1000;
    const max = 9999;
    return Math.floor(Math.random() * (max - min + 1) + min).toString();
  }

  // New Worker Form State
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [accountType, setAccountType] = useState('Cashier');
  const [role, setRole] = useState<Role>('Cashier');
  const [addRoles, setAddRoles] = useState<Role[]>(['Cashier']);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [department, setDepartment] = useState('');
  const [pin, setPin] = useState(generateRandomPin());
  const [showFormPin, setShowFormPin] = useState(true);
  const [commissionRate, setCommissionRate] = useState<number>(5);
  const [notes, setNotes] = useState('');
  const [addCustomRoleTitle, setAddCustomRoleTitle] = useState<string>('');
  const [addPermissions, setAddPermissions] = useState<WorkerPermissions>(() => ({
    ...DEFAULT_ROLE_WORKER_PERMISSIONS['Cashier'],
  }));
  const [showAddPermissionsSection, setShowAddPermissionsSection] = useState(false);

  const duplicateAddWorkerMatch = useMemo(() => {
    if (!showAddModal) return null;
    if (!name.trim() && !phone.trim()) return null;
    return findDuplicateWorker({ name, phone }, users);
  }, [showAddModal, name, phone, users]);

  const duplicateEditWorkerMatch = useMemo(() => {
    if (!editingUser) return null;
    if (!editingUser.name?.trim() && !editingUser.phone?.trim()) return null;
    return findDuplicateWorker(
      { id: editingUser.id, name: editingUser.name, phone: editingUser.phone },
      users,
      editingUser.id
    );
  }, [editingUser, users]);

  // Filtered workers list (unconditional top-level hooks)
  const filteredWorkers = useMemo(() => {
    return users.filter((u) => {
      // Search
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

      // Role filter (matches any of the worker's assigned roles)
      if (selectedRoleFilter !== 'all' && !hasRole(u, selectedRoleFilter as Role)) {
        return false;
      }

      // Status filter
      if (selectedStatusFilter !== 'all') {
        const userStatus = u.status || 'active';
        if (userStatus !== selectedStatusFilter) {
          return false;
        }
      }

      return true;
    });
  }, [users, searchTerm, selectedRoleFilter, selectedStatusFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => (u.status || 'active') === 'active').length;
    const cashiers = users.filter((u) => u.role === 'Cashier').length;
    const managers = users.filter((u) => u.role === 'Manager').length;
    const inventory = users.filter((u) => u.role === 'Inventory Staff').length;
    const admins = users.filter((u) => u.role === 'Admin').length;
    return { total, active, cashiers, managers, inventory, admins };
  }, [users]);

  if (!isOpen) return null;

  const showNotification = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setFeedbackMessage({ type, text });
    setTimeout(() => {
      setFeedbackMessage(null);
    }, 3500);
  };

  const handleVerifySupervisorPin = (pinToTest: string) => {
    const matched = users.find(
      (u) => (hasRole(u, 'Admin') || hasRole(u, 'Manager')) && u.pin === pinToTest.trim()
    );
    if (matched) {
      setSupervisorUser(matched);
      setIsSupervisorUnlocked(true);
      setSupervisorPinInput('');
      setSupervisorError('');
      showNotification(`Authorized by ${matched.name} (${matched.role})`, 'success');
    } else {
      setSupervisorError('Invalid Supervisor PIN. Only Manager or Administrator PIN is accepted.');
      setSupervisorPinInput('');
    }
  };

  const togglePinVisibility = (targetUser: User) => {
    if (effectiveRole !== 'Admin' && targetUser.id !== currentUser.id) {
      showNotification('Security Notice: Only Store Administrators can reveal other workers\' PINs.', 'error');
      return;
    }
    setVisiblePins((prev) => ({
      ...prev,
      [targetUser.id]: !prev[targetUser.id],
    }));
  };

  const handleCopyPin = (targetUser: User) => {
    if (effectiveRole !== 'Admin' && targetUser.id !== currentUser.id) {
      showNotification('Security Notice: Only Store Administrators can copy other workers\' PINs.', 'error');
      return;
    }
    navigator.clipboard.writeText(targetUser.pin);
    setCopiedPinId(targetUser.id);
    showNotification(`Copied security PIN for ${targetUser.name}`, 'info');
    setTimeout(() => setCopiedPinId(null), 2000);
  };

  const handleRegenerateWorkerPin = (targetUser: User) => {
    if (targetUser.role === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can reset an Administrator\'s PIN.', 'error');
      return;
    }
    const newPin = generateRandomPin();
    onUpdateUser({
      ...targetUser,
      pin: newPin,
    });
    showNotification(`Generated new PIN for ${targetUser.name}`, 'success');
  };

  const handleToggleStatus = (user: User) => {
    const newStatus = user.status === 'inactive' ? 'active' : 'inactive';
    onUpdateUser({
      ...user,
      status: newStatus,
    });
    showNotification(
      `Worker ${user.name} is now marked as ${newStatus.toUpperCase()}`,
      newStatus === 'active' ? 'success' : 'info'
    );
  };

  const handleToggleBiometric = (targetUser: User) => {
    const isEnrolled = isUserBiometricEnrolled(targetUser.id) || Boolean(targetUser.biometricEnrolled);
    if (isEnrolled) {
      unenrollUserBiometric(targetUser.id);
      onUpdateUser({
        ...targetUser,
        biometricEnrolled: false,
      });
      showNotification(`Biometric fingerprint disabled for ${targetUser.name}`, 'info');
    } else {
      enrollUserBiometric(targetUser, 'platform_fingerprint');
      onUpdateUser({
        ...targetUser,
        biometricEnrolled: true,
        biometricEnrolledAt: new Date().toISOString(),
      });
      showNotification(`Biometric fingerprint successfully enrolled for ${targetUser.name}`, 'success');
    }
  };

  const handleOpenAddModal = () => {
    setName('');
    setUsername('');
    setAccountType('Cashier');
    setRole('Cashier');
    setAddRoles(['Cashier']);
    setPhone('');
    setEmail('');
    setStatus('active');
    setDepartment('');
    setPin(generateRandomPin());
    setShowFormPin(true);
    setCommissionRate(5);
    setNotes('');
    setAddCustomRoleTitle('');
    setAddPermissions({ ...DEFAULT_ROLE_WORKER_PERMISSIONS['Cashier'] });
    setShowAddPermissionsSection(false);
    setShowAddModal(true);
  };

  const handleCreateWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showNotification('Please enter the worker full name.', 'error');
      return;
    }

    if (duplicateAddWorkerMatch) {
      showNotification(
        `Blocked duplicate: "${duplicateAddWorkerMatch.existingRecord.name}" already exists (${duplicateAddWorkerMatch.matchReason}).`,
        'error'
      );
      return;
    }

    if (role === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can create new Administrator accounts.', 'error');
      return;
    }

    const trimmedPin = pin.trim();
    if (!trimmedPin || trimmedPin.length < 4) {
      showNotification('PIN must be at least 4 digits.', 'error');
      return;
    }

    // Check duplicate PIN - warn clearly with non-blocking feedback if needed
    const duplicatePinUser = users.find((u) => u.pin === trimmedPin);
    if (duplicatePinUser) {
      showNotification(
        `PIN "${trimmedPin}" is already used by ${duplicatePinUser.name}. Please choose a unique PIN.`,
        'error'
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail) {
      const duplicateEmailUser = users.find(
        (u) => String(u.email || '').trim().toLowerCase() === trimmedEmail.toLowerCase()
      );
      if (duplicateEmailUser) {
        showNotification(
          `Email "${trimmedEmail}" is already assigned to ${duplicateEmailUser.name}. Use a unique email for each worker.`,
          'error'
        );
        return;
      }
    }

    const cleanRoles = addRoles.filter((r) => r !== 'Custom');
    const resolvedPrimaryRole: Role = cleanRoles.includes('Admin')
      ? 'Admin'
      : cleanRoles.length > 0
      ? cleanRoles[0]
      : role || 'Custom';
    const combinedPerms = getCombinedPermissionsForRoles(cleanRoles);
    const derivedUsername =
      username.trim() ||
      name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: name.trim(),
      username: derivedUsername || undefined,
      accountType: accountType.trim() || resolvedPrimaryRole,
      role: resolvedPrimaryRole,
      roles: cleanRoles,
      assignedRoles: cleanRoles,
      phone: phone.trim() || undefined,
      email: trimmedEmail,
      status: status,
      isActive: status === 'active',
      department: department.trim() || undefined,
      hireDate: new Date().toISOString().slice(0, 10),
      pin: trimmedPin,
      commissionRate: Number(commissionRate) || 0,
      notes: notes.trim() || undefined,
      customRoleTitle: addCustomRoleTitle.trim() || undefined,
      permissions: { ...DEFAULT_EMPTY_PERMISSIONS, ...combinedPerms, ...addPermissions },
      updatedAt: new Date().toISOString(),
    };

    onAddUser(newUser);
    setShowAddModal(false);
    showNotification(`Worker saved — "${newUser.name}" added with ${cleanRoles.length} assigned roles!`, 'success');
  };

  const handleSaveEditWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editingUser.name.trim()) return;

    if (duplicateEditWorkerMatch) {
      showNotification(
        `Blocked duplicate: "${duplicateEditWorkerMatch.existingRecord.name}" already exists (${duplicateEditWorkerMatch.matchReason}).`,
        'error'
      );
      return;
    }

    const trimmedPin = String(editingUser.pin || '').trim();
    if (!/^\d{4,6}$/.test(trimmedPin)) {
      showNotification('PIN must be 4 to 6 numeric digits.', 'error');
      return;
    }

    const duplicatePinUser = users.find(
      (u) => u.id !== editingUser.id && String(u.pin || '').trim() === trimmedPin
    );
    if (duplicatePinUser) {
      showNotification(
        `PIN "${trimmedPin}" is already used by ${duplicatePinUser.name}. Choose a unique PIN for this worker.`,
        'error'
      );
      return;
    }

    const trimmedEmail = String(editingUser.email || '').trim();
    if (trimmedEmail) {
      const duplicateEmailUser = users.find(
        (u) =>
          u.id !== editingUser.id &&
          String(u.email || '').trim().toLowerCase() === trimmedEmail.toLowerCase()
      );
      if (duplicateEmailUser) {
        showNotification(
          `Email "${trimmedEmail}" is already assigned to ${duplicateEmailUser.name}. Use a unique email for each worker.`,
          'error'
        );
        return;
      }
    }

    if (hasRole(editingUser, 'Admin') && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can assign the Administrator role.', 'error');
      return;
    }

    const currentRoles = getUserRoles(editingUser);
    const isOwner = isProtectedOwnerAccount(editingUser);
    const finalRoles = isOwner && !currentRoles.includes('Admin') ? [...currentRoles, 'Admin' as Role] : currentRoles;
    const resolvedStatus: 'active' | 'inactive' =
      editingUser.status === 'inactive' ? 'inactive' : 'active';
    const finalUser: User = {
      ...editingUser,
      name: editingUser.name.trim(),
      email: trimmedEmail,
      pin: trimmedPin,
      status: resolvedStatus,
      isActive: resolvedStatus === 'active',
      role: finalRoles.includes('Admin')
        ? 'Admin'
        : finalRoles.length > 0
        ? finalRoles[0]
        : 'Custom',
      roles: finalRoles,
      assignedRoles: finalRoles,
      updatedAt: new Date().toISOString(),
    };

    onUpdateUser(finalUser);
    showNotification(`Worker saved — Updated profile for ${finalUser.name}`, 'success');
    setEditingUser(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteTargetUser) return;

    if (users.length <= 1) {
      showNotification('Cannot delete the only remaining worker in the system.', 'error');
      setDeleteTargetUser(null);
      return;
    }

    // Check if non-admin is trying to delete an Admin
    if (deleteTargetUser.role === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can delete an Administrator account.', 'error');
      setDeleteTargetUser(null);
      return;
    }

    // Check if only 1 admin left
    const adminCount = users.filter((u) => u.role === 'Admin').length;
    if (deleteTargetUser.role === 'Admin' && adminCount <= 1) {
      showNotification('Cannot delete the only remaining Administrator. Please promote another user first.', 'error');
      setDeleteTargetUser(null);
      return;
    }

    const deletedName = deleteTargetUser.name;
    onDeleteUser(deleteTargetUser.id);
    setDeleteTargetUser(null);
    showNotification(`Worker account "${deletedName}" has been deleted.`, 'info');
  };

  const roleBadges: Record<string, { badge: string; border: string }> = {
    Admin: { badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40', border: 'border-rose-900/50' },
    Manager: { badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', border: 'border-amber-900/50' },
    Cashier: { badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40', border: 'border-sky-900/50' },
    'Inventory Staff': { badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', border: 'border-cyan-900/50' },
    'Sales Role': { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', border: 'border-emerald-900/50' },
    'Stock Ins Role': { badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40', border: 'border-teal-900/50' },
    'Stock Setup Role': { badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', border: 'border-indigo-900/50' },
    'Expenses Role': { badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40', border: 'border-orange-900/50' },
  };

  const getRoleBadge = (r: string) => {
    if (roleBadges[r]) return roleBadges[r];
    const lower = r.toLowerCase();
    if (lower.includes('sale') || lower.includes('customer') || lower.includes('order') || lower.includes('commission')) {
      return { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', border: 'border-emerald-900/50' };
    }
    if (lower.includes('stock in') || lower.includes('supplier') || lower.includes('supplies') || lower.includes('bad stock')) {
      return { badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40', border: 'border-teal-900/50' };
    }
    if (lower.includes('product') || lower.includes('offer') || lower.includes('balance') || lower.includes('out of stock')) {
      return { badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', border: 'border-indigo-900/50' };
    }
    if (lower.includes('expense')) {
      return { badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40', border: 'border-orange-900/50' };
    }
    return { badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40', border: 'border-purple-900/50' };
  };

  const handleAssignAll21Roles = (targetUser: User) => {
    if (hasRole(targetUser, 'Admin') && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can modify Administrator accounts.', 'error');
      return;
    }
    const updatedUser = assignAll21RolesToWorker(targetUser);
    onUpdateUser(updatedUser);
    showNotification(`Assigned all ${PERMISSION_DEFINITIONS.length} functional capability roles to ${targetUser.name}!`, 'success');
  };

  const handleQuickAssignRole = (targetUser: User, newRole: Role) => {
    if (hasRole(targetUser, 'Admin') && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can reassign an Administrator account.', 'error');
      return;
    }
    if (newRole === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can assign the Administrator role.', 'error');
      return;
    }

    const updatedUser = applyRoleToWorker(targetUser, newRole);
    onUpdateUser(updatedUser);
    showNotification(`Assigned primary role "${newRole}" to ${targetUser.name} with updated role permissions!`, 'success');
  };

  const handleQuickToggleRole = (targetUser: User, roleToToggle: Role) => {
    if (roleToToggle === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can assign or revoke the Administrator role.', 'error');
      return;
    }
    const isOwner = targetUser.id === 'usr-1' || targetUser.email?.toLowerCase() === 'admin@rofani.co.ke';
    if (roleToToggle === 'Admin' && isOwner && hasRole(targetUser, 'Admin')) {
      showNotification('Store owner account must retain Administrator role.', 'error');
      return;
    }

    const updatedUser = toggleRoleOnWorker(targetUser, roleToToggle);
    onUpdateUser(updatedUser);
    const hasItNow = hasRole(updatedUser, roleToToggle);
    showNotification(
      `${hasItNow ? 'Assigned' : 'Removed'} role "${roleToToggle}" ${hasItNow ? 'to' : 'from'} ${targetUser.name}!`,
      'success'
    );
  };

  const handleQuickToggleCategory = (
    targetUser: User,
    category: 'sales' | 'stockIns' | 'stockSetup' | 'expenses' | 'other'
  ) => {
    if (targetUser.role === 'Admin' && effectiveRole !== 'Admin') {
      showNotification('Security Notice: Only an Administrator can modify Administrator permissions.', 'error');
      return;
    }

    const updatedUser = toggleRoleCategoryOnWorker(targetUser, category);
    onUpdateUser(updatedUser);
    const categoryLabels = {
      sales: 'Sales Role',
      stockIns: 'Stock Ins Role',
      stockSetup: 'Stock Setup Role',
      expenses: 'Expenses Role',
      other: 'Other Roles',
    };
    showNotification(`Updated ${categoryLabels[category]} bundle for ${targetUser.name}!`, 'success');
  };

  if (!isDirectlyAuthorized && !isSupervisorUnlocked) {
    return (
      <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
        <div className="relative bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md shadow-2xl p-6 flex flex-col items-center text-center animate-in fade-in zoom-in-95 duration-200 my-auto">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
            aria-label="Close authorization dialog"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 shadow-inner">
            <Lock className="w-8 h-8" />
          </div>

          <h2 className="text-lg font-black text-slate-100 mb-1">
            Supervisor Authorization Required
          </h2>
          <p className="text-xs text-slate-400 mb-5 leading-relaxed">
            Worker accounts & terminal PIN management is restricted to <strong className="text-slate-200">Store Managers</strong> and <strong className="text-slate-200">Administrators</strong>. Enter an authorized Supervisor PIN to continue.
          </p>

          <div className="w-full bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-center gap-3 py-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-3.5 h-3.5 rounded-full border transition-all ${
                    supervisorPinInput.length > i
                      ? 'bg-amber-400 border-amber-400 scale-110 shadow-sm shadow-amber-500/50'
                      : 'border-slate-700 bg-slate-900'
                  }`}
                />
              ))}
            </div>

            {supervisorError && (
              <p className="text-[11px] text-rose-400 font-bold bg-rose-950/60 border border-rose-900 px-3 py-1.5 rounded-xl">
                {supervisorError}
              </p>
            )}

            {/* Keypad */}
            <div className="grid grid-cols-3 gap-2 pt-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  onClick={() => {
                    if (supervisorPinInput.length < 8) {
                      const next = supervisorPinInput + digit;
                      setSupervisorPinInput(next);
                      setSupervisorError('');
                      if (next.length === 4) {
                        handleVerifySupervisorPin(next);
                      }
                    }
                  }}
                  className="py-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-slate-200 font-mono font-bold text-base border border-slate-800 transition"
                >
                  {digit}
                </button>
              ))}
              <button
                onClick={() => {
                  setSupervisorPinInput('');
                  setSupervisorError('');
                }}
                className="py-3 rounded-xl bg-slate-900/60 hover:bg-slate-800 text-slate-400 text-xs font-bold border border-slate-800/80 transition"
              >
                Clear
              </button>
              <button
                onClick={() => {
                  if (supervisorPinInput.length < 8) {
                    const next = supervisorPinInput + '0';
                    setSupervisorPinInput(next);
                    setSupervisorError('');
                    if (next.length === 4) {
                      handleVerifySupervisorPin(next);
                    }
                  }
                }}
                className="py-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-slate-200 font-mono font-bold text-base border border-slate-800 transition"
              >
                0
              </button>
              <button
                onClick={() => {
                  setSupervisorPinInput((prev) => prev.slice(0, -1));
                  setSupervisorError('');
                }}
                className="py-3 rounded-xl bg-slate-900/60 hover:bg-slate-800 text-slate-400 text-xs font-bold border border-slate-800/80 transition"
              >
                ⌫
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full mt-4">
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition"
            >
              Cancel & Return
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm overflow-y-auto [-webkit-overflow-scrolling:touch] overscroll-contain md:overflow-hidden md:flex md:items-center md:justify-center p-0 md:p-4">
      <div className="bg-slate-900 border-0 md:border md:border-slate-800 rounded-none md:rounded-3xl w-full max-w-5xl shadow-2xl min-h-full md:min-h-0 md:h-auto md:max-h-[92dvh] flex flex-col md:overflow-hidden">
        
        {/* COMPACT SINGLE-ROW STICKY MOBILE TOP BAR (< 768px) */}
        <div className="md:hidden sticky top-0 z-30 shrink-0 px-3 py-2 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 flex items-center justify-between gap-2 min-h-[48px]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition active:scale-95"
            aria-label="Back to Staff Roster"
          >
            <ArrowLeft className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Back</span>
          </button>

          <span className="text-xs font-extrabold text-slate-100 truncate px-1">
            Full Staff PIN Manager
          </span>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 hover:bg-slate-800 bg-slate-900 border border-slate-800 text-slate-300 hover:text-white rounded-xl transition shrink-0 flex items-center justify-center cursor-pointer"
            title="Close window"
            aria-label="Close Staff & Worker Management"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* DESKTOP MODAL HEADER (>= 768px) */}
        <div className="hidden md:flex p-5 border-b border-slate-800 items-center justify-between gap-3 bg-slate-950 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-2.5 bg-sky-950 border border-sky-800 text-sky-400 rounded-2xl shadow-inner shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-extrabold text-lg text-slate-100 truncate">
                  Staff & Worker Management
                </h2>
                <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold shrink-0 whitespace-nowrap">
                  {users.length} {users.length === 1 ? 'Worker' : 'Workers'}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Add, edit, and delete staff accounts, configure 4-digit security PINs, roles, and terminal permissions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="bg-sky-600 hover:bg-sky-500 text-white font-extrabold px-3.5 py-2 rounded-xl text-xs transition flex items-center gap-1.5 shadow-lg shadow-sky-600/25 whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>+ Add Worker</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl transition shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              title="Close window"
              aria-label="Close Staff & Worker Management"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* FLOATING NOTIFICATION FEEDBACK TOAST */}
        {feedbackMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[220] max-w-sm px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2.5 shadow-2xl backdrop-blur-md transition-all ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/70 text-emerald-100'
                : feedbackMessage.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/70 text-rose-100'
                : 'bg-sky-950/95 border-sky-500/70 text-sky-100'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : feedbackMessage.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
              )}
              <span>{feedbackMessage.text}</span>
            </div>
            <button
              onClick={() => setFeedbackMessage(null)}
              className="text-slate-300 hover:text-white ml-2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* UNIFIED FULL-PAGE SCROLLABLE BODY (title block, + Add Worker, tabs, stats, search/filters, and worker cards scroll together on mobile) */}
        <div className="flex-1 min-w-0 md:min-h-0 md:overflow-y-auto [-webkit-overflow-scrolling:touch] overscroll-contain flex flex-col">
          {/* MOBILE SCROLLABLE TITLE BLOCK (< 768px — scrolls naturally out of the way) */}
          <div className="md:hidden px-3.5 py-3.5 bg-slate-950 border-b border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-2.5 min-w-0">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div className="p-2 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl shadow-inner shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                    <h2 className="font-extrabold text-base text-slate-100 leading-tight break-words">
                      Staff & Worker Management
                    </h2>
                    <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px] px-2 py-0.5 rounded-full font-mono font-bold shrink-0 whitespace-nowrap">
                      {users.length} {users.length === 1 ? 'Worker' : 'Workers'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug mt-1">
                    Add, edit, and delete staff accounts, configure 4-digit security PINs, roles, and terminal permissions
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="w-full bg-sky-600 hover:bg-sky-500 text-white font-extrabold px-3.5 py-2.5 rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-lg shadow-sky-600/25 min-h-[42px] cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>+ Add Worker</span>
            </button>
          </div>

          {/* VIEW TABS BAR */}
          <div className="px-3.5 md:px-6 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-1.5 bg-slate-900/90 p-1 rounded-2xl border border-slate-800 w-full md:w-auto min-w-0">
              <button
                type="button"
                id="btn-tab-workers-directory"
                onClick={() => setCurrentView('cards')}
                className={`justify-center px-3 md:px-3.5 py-2 md:py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1.5 min-w-0 ${
                  currentView === 'cards'
                    ? 'bg-sky-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Worker Profiles & Accounts</span>
              </button>
              <button
                type="button"
                id="btn-tab-roles-matrix"
                onClick={() => setCurrentView('matrix')}
                className={`justify-center px-3 md:px-3.5 py-2 md:py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1.5 min-w-0 ${
                  currentView === 'matrix'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Flexible Roles Matrix</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-bold shrink-0 ${
                  currentView === 'matrix' ? 'bg-emerald-800 text-white' : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                }`}>
                  21 Roles
                </span>
              </button>
            </div>

            <div className="text-[11px] text-slate-400 hidden md:flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Granular role adjustments apply across POS & Inventory in real time</span>
            </div>
          </div>

          {currentView === 'matrix' ? (
            <div className="p-3.5 md:p-6 pb-24 md:pb-8 flex-1 min-w-0">
              <FlexibleRolesMatrixView
                users={users}
                onUpdateUser={onUpdateUser}
                currentUser={currentUser}
                onOpenDetailedModal={(worker) => setAdjustingPermissionsUser(worker)}
              />
            </div>
          ) : (
            <>
              {/* STATS OVERVIEW BAR */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 p-3.5 md:px-6 bg-slate-950/60 border-b border-slate-800 text-xs min-w-0">
            <div className="bg-slate-900/80 border border-slate-800 p-2.5 rounded-xl flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase truncate">Total Workers</div>
                <div className="text-base font-extrabold text-slate-100 tabular-nums">{stats.total}</div>
              </div>
              <div className="text-[10px] text-emerald-400 font-bold bg-emerald-950/80 border border-emerald-800/80 px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap">
                {stats.active} Active
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 p-2.5 rounded-xl flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase truncate">Cashiers (POS)</div>
                <div className="text-base font-extrabold text-sky-400 tabular-nums">{stats.cashiers}</div>
              </div>
              <span className="text-[10px] text-slate-500 font-mono shrink-0">Front-desk</span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 p-2.5 rounded-xl flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase truncate">Managers & Admins</div>
                <div className="text-base font-extrabold text-amber-400 tabular-nums">{stats.managers + stats.admins}</div>
              </div>
              <span className="text-[10px] text-slate-500 font-mono shrink-0">Supervisors</span>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 p-2.5 rounded-xl flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 font-semibold uppercase truncate">Inventory Staff</div>
                <div className="text-base font-extrabold text-emerald-400 tabular-nums">{stats.inventory}</div>
              </div>
              <span className="text-[10px] text-slate-500 font-mono shrink-0">Stock Audit</span>
            </div>
          </div>

          {/* SEARCH & FILTERS BAR */}
          <div className="p-3.5 md:px-6 bg-slate-950/40 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 min-w-0">
            <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2 flex-1 min-w-0 w-full">
              {/* Search */}
              <div className="relative flex-1 min-w-0 w-full md:w-auto">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-sky-400" />
                <input
                  type="text"
                  placeholder="Search worker by name, role, email, phone, or PIN..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pl-8 pr-7 py-2 md:py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500 transition"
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
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700/80 rounded-xl px-2.5 py-1.5 md:py-1 text-xs min-w-0 overflow-hidden">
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
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700/80 rounded-xl px-2.5 py-1.5 md:py-1 text-xs min-w-0 overflow-hidden">
                  <select
                    value={selectedStatusFilter}
                    onChange={(e) => setSelectedStatusFilter(e.target.value)}
                    className="bg-transparent text-slate-200 text-xs focus:outline-none cursor-pointer font-medium w-full min-w-0 truncate"
                  >
                    <option value="all" className="bg-slate-900 text-slate-200">All Statuses</option>
                    <option value="active" className="bg-slate-900 text-slate-200">Active Only</option>
                    <option value="inactive" className="bg-slate-900 text-slate-200">Inactive Only</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 shrink-0">
              Showing <strong className="text-slate-200">{filteredWorkers.length}</strong> of {users.length} workers
            </div>
          </div>

          {/* WORKERS GRID LIST */}
          <div className="p-3.5 md:p-6 pb-24 md:pb-8 space-y-4 min-w-0">
          {filteredWorkers.length === 0 ? (
            <div className="text-center py-12 bg-slate-950/40 border border-dashed border-slate-800 rounded-3xl p-6 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-200">No Workers Match Your Filters</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {searchTerm || selectedRoleFilter !== 'all' || selectedStatusFilter !== 'all'
                  ? 'Try clearing the search text or adjusting the role and status filters.'
                  : 'Get started by adding your first employee to the POS terminal.'}
              </p>
              {(searchTerm || selectedRoleFilter !== 'all' || selectedStatusFilter !== 'all') ? (
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedRoleFilter('all');
                    setSelectedStatusFilter('all');
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-xl transition"
                >
                  Reset Filters
                </button>
              ) : (
                <button
                  onClick={handleOpenAddModal}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl transition"
                >
                  + Add First Worker
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              {filteredWorkers.map((u) => {
                const isPinVisible = visiblePins[u.id];
                const isCopied = copiedPinId === u.id;
                const isCurrent = currentUser.id === u.id;
                const isInactive = u.status === 'inactive';
                const badgeConfig = roleBadges[u.role] || roleBadges.Cashier;

                return (
                  <div
                    key={u.id}
                    className={`bg-slate-950 border ${badgeConfig.border} p-3.5 md:p-4 rounded-2xl space-y-3.5 relative group hover:border-slate-700 transition shadow-md min-w-0 max-w-full overflow-hidden ${
                      isInactive ? 'opacity-70 bg-slate-950/60' : ''
                    }`}
                  >
                    {/* Top User Info (Stacks vertically on < 768px to prevent horizontal clipping) */}
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 min-w-0">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="relative shrink-0">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 flex items-center justify-center text-white font-extrabold text-base shadow border border-slate-700">
                            {u.name.charAt(0).toUpperCase()}
                          </div>
                          <div
                            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-slate-950 ${
                              isInactive ? 'bg-slate-500' : 'bg-emerald-500'
                            }`}
                            title={isInactive ? 'Account Inactive' : 'Active Account'}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="font-extrabold text-slate-100 text-sm break-words">{u.name}</span>
                            {u.username && (
                              <span className="bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-mono px-1.5 py-0.2 rounded max-w-full truncate">
                                @{u.username}
                              </span>
                            )}
                            {u.accountType && (
                              <span className="bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[10px] font-semibold px-1.5 py-0.2 rounded max-w-full break-words whitespace-normal">
                                {u.accountType}
                              </span>
                            )}
                            {isCurrent && (
                              <span className="bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[9px] font-bold px-1.5 py-0.2 rounded font-mono whitespace-nowrap">
                                YOU (LOGGED IN)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 min-w-0">
                            {u.email && (
                              <span className="flex items-center gap-1 min-w-0 max-w-full">
                                <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="break-all">{u.email}</span>
                              </span>
                            )}
                            {u.phone && (
                              <span className="flex items-center gap-1 min-w-0 max-w-full">
                                <Phone className="w-3 h-3 text-slate-500 shrink-0" />
                                <span className="break-all">{u.phone}</span>
                              </span>
                            )}
                          </div>
                          {u.department && (
                            <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 min-w-0">
                              <Building className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="break-words">{u.department}</span>
                            </div>
                          )}
                          <div className="flex items-start gap-1.5 mt-1 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${isInactive ? 'bg-slate-500' : isCurrent ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500'}`} />
                            <span className="text-[10px] font-bold text-emerald-300 leading-snug break-words">
                              {isCurrent ? '🟢 Online / Logged In (Clocked In at 08:30 AM)' : isInactive ? '⚪ Offline / Not Clocked In' : '🟢 Online / Shift Active'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-start md:items-end gap-1.5 w-full md:w-auto md:max-w-[230px] min-w-0">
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

                    {/* PIN Security Row */}
                    <div className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 min-w-0 max-w-full">
                      <div className="flex items-center gap-2 min-w-0">
                        <KeyRound className="w-4 h-4 text-sky-400 shrink-0" />
                        <span className="text-[11px] text-slate-400 font-semibold whitespace-nowrap">Security PIN:</span>
                        <span className="font-mono font-black text-sm text-sky-300 tracking-wider">
                          {isPinVisible ? u.pin : '••••'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 flex-wrap">
                        {/* Show/Hide PIN */}
                        <button
                          title={isPinVisible ? 'Hide PIN' : 'Reveal PIN'}
                          onClick={() => togglePinVisibility(u)}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
                        >
                          {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>

                        {/* Copy PIN */}
                        <button
                          title="Copy Security PIN"
                          onClick={() => handleCopyPin(u)}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-sky-400 rounded-lg transition"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>

                        {/* Regenerate PIN */}
                        <button
                          title="Generate New Random Security PIN"
                          onClick={() => handleRegenerateWorkerPin(u)}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-amber-400 rounded-lg transition"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>

                        {/* Print Credential Slip */}
                        <button
                          title="Print Worker Credential Card / ID Slip"
                          onClick={() => setPrintedUser(u)}
                          className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-emerald-400 rounded-lg transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Quick Role Selection Bar */}
                    <div className="bg-slate-900/80 border border-slate-800 p-2.5 rounded-xl space-y-2 min-w-0 max-w-full">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-slate-300 font-semibold shrink-0">
                          <Sliders className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>Primary Role:</span>
                        </div>
                        <select
                          value={u.role}
                          onChange={(e) => handleQuickAssignRole(u, e.target.value as Role)}
                          className="w-full md:w-auto max-w-full min-w-0 truncate bg-slate-950 border border-slate-700 text-slate-200 text-xs font-bold rounded-lg px-2.5 py-1.5 md:py-1 focus:outline-none focus:border-sky-500 cursor-pointer shadow-sm hover:border-slate-600 transition"
                          title="Quickly change this worker's primary role and automatically apply its default permissions"
                        >
                          <option value="Sales Role">Sales Role (POS, Orders & Commission)</option>
                          <option value="Stock Ins Role">Stock Ins Role (Receiving & Supplies)</option>
                          <option value="Stock Setup Role">Stock Setup Role (Products & Balance)</option>
                          <option value="Expenses Role">Expenses Role (Daily Expenses)</option>
                          <option value="Cashier">Cashier (Standard POS Sales)</option>
                          <option value="Inventory Staff">Inventory Staff (Storekeeper)</option>
                          <option value="Manager">Branch Manager (Operations)</option>
                          <option value="Admin">Administrator (Owner)</option>
                        </select>
                      </div>

                      {/* Redesigned Assigned Roles & Categorized Permissions */}
                      <AssignedRolesPermissionsSection
                        compact
                        roles={getUserRoles(u)}
                        permissions={getWorkerPermissions(u)}
                        primaryRole={u.role}
                        isOwnerProtected={isProtectedOwnerAccount(u)}
                        canAssignAdmin={effectiveRole === 'Admin'}
                        onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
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
                        onNotify={(msg, type) => showNotification(msg, type || 'info')}
                      />

                      {effectiveRole === 'Admin' && !isProtectedOwnerAccount(u) && (
                        <div className="pt-2 border-t border-slate-800/80">
                          <FinancialPermissionsEditor
                            compact
                            value={getWorkerFinancialPermissions(u)}
                            onChange={(nextFp) => {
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
                            onNotify={(msg) => showNotification(msg, 'info')}
                          />
                        </div>
                      )}
                    </div>

                    {/* Flexible Roles & Permissions Summary */}
                    {(() => {
                      const perms = getWorkerPermissions(u);
                      const activeCount = Object.values(perms).filter(Boolean).length;
                      return (
                        <div className="bg-slate-900/60 border border-slate-800/80 px-2.5 py-2 md:py-1.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0 max-w-full">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="text-slate-400">Total Active Roles:</span>
                            <span className="font-mono font-bold text-emerald-300 tabular-nums">
                              {activeCount} / {PERMISSION_DEFINITIONS.length} Capabilities
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAdjustingPermissionsUser(u)}
                            className="text-[10px] font-bold text-sky-400 hover:text-sky-300 bg-sky-950/80 hover:bg-sky-900 border border-sky-800/80 px-2.5 py-1 md:py-0.5 rounded-lg transition flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Sliders className="w-3 h-3 shrink-0" />
                            <span>Detailed Config</span>
                          </button>
                        </div>
                      );
                    })()}

                    {/* Bottom Metadata & Management Actions */}
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 pt-2 border-t border-slate-800/80 text-xs min-w-0">
                      <div className="flex items-center gap-2 text-slate-400 text-[11px] min-w-0">
                        <span className="flex items-center gap-1 font-mono text-amber-300 font-bold whitespace-nowrap">
                          <Percent className="w-3 h-3 text-amber-400 shrink-0" />
                          <span>{u.commissionRate ?? 5}% Commission</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                        {/* Adjust Flexible Roles Button */}
                        <button
                          type="button"
                          id={`btn-adjust-permissions-${u.id}`}
                          onClick={() => setAdjustingPermissionsUser(u)}
                          title="Adjust Flexible Roles & Permissions"
                          className="px-2 py-1.5 hover:bg-emerald-950 text-emerald-400 hover:text-emerald-300 border border-emerald-900/80 rounded-lg transition flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                        >
                          <Sliders className="w-3.5 h-3.5 shrink-0" />
                          <span>Roles</span>
                        </button>

                        {/* Biometric Fingerprint Enrollment */}
                        <button
                          type="button"
                          onClick={() => handleToggleBiometric(u)}
                          title={
                            isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                              ? 'Fingerprint Enrolled (Click to toggle)'
                              : 'Enroll Device Fingerprint'
                          }
                          className={`px-2 py-1.5 rounded-lg border transition flex items-center gap-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                            isUserBiometricEnrolled(u.id) || u.biometricEnrolled
                              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/80 shadow-sm'
                              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-emerald-400 hover:border-slate-700'
                          }`}
                        >
                          <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isUserBiometricEnrolled(u.id) || u.biometricEnrolled ? 'Fingerprint On' : 'Biometric'}
                          </span>
                        </button>

                        {/* Toggle Active/Inactive */}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          title={isInactive ? 'Activate Worker Account' : 'Deactivate Worker Account'}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition border whitespace-nowrap ${
                            isInactive
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-800 hover:bg-emerald-900'
                              : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {isInactive ? 'Activate' : 'Deactivate'}
                        </button>

                        {/* Edit Worker */}
                        <button
                          type="button"
                          onClick={() => setEditingUser(u)}
                          title="Edit Worker Profile & Credentials"
                          className="px-2 py-1.5 hover:bg-slate-800 text-slate-300 hover:text-sky-300 border border-slate-800 rounded-lg transition flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                        >
                          <Edit2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Edit</span>
                        </button>

                        {/* Delete Worker - Safe Dialog Trigger */}
                        <button
                          type="button"
                          onClick={() => setDeleteTargetUser(u)}
                          title="Delete Worker Account"
                          className="px-2 py-1.5 hover:bg-rose-950 text-slate-400 hover:text-rose-400 border border-slate-800 hover:border-rose-800 rounded-lg transition flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </>
      )}
        </div>

        {/* MODAL 1: ADD NEW WORKER */}
        {showAddModal && (
          <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
            <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-lg h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
              <div className="sticky top-0 z-20 shrink-0 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-100 text-base">Add New Worker Account</h3>
                    <p className="text-[11px] text-slate-400">Enroll new employee, configure role &amp; independent PIN</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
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

                {/* Full Name & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Worker Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mary Wanjiku"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Worker Role *</label>
                    <select
                      value={role}
                      onChange={(e) => {
                        const newRole = e.target.value as Role;
                        setRole(newRole);
                        if (newRole === 'Custom') {
                          setAddRoles([]);
                          setAddPermissions({ ...DEFAULT_EMPTY_PERMISSIONS });
                        } else {
                          setAddRoles([newRole]);
                          setAddPermissions({ ...DEFAULT_ROLE_WORKER_PERMISSIONS[newRole] });
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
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
                      <option value="Custom">Custom Permissions</option>
                    </select>
                  </div>
                </div>

                {/* Account Type & Username */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Account Type</label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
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
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Redesigned Assigned Roles & Categorized Permissions */}
                <AssignedRolesPermissionsSection
                  roles={addRoles}
                  permissions={addPermissions}
                  primaryRole={role}
                  canAssignAdmin={effectiveRole === 'Admin'}
                  onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
                    setAddRoles(nextRoles);
                    setRole(primaryRole);
                    setAddPermissions(nextPerms);
                  }}
                  onNotify={(msg, type) => showNotification(msg, type || 'info')}
                />

                {/* Phone & Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Phone / Mobile</label>
                    <input
                      type="tel"
                      placeholder="e.g. +254 712 345 678"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                    <input
                      type="email"
                      placeholder="e.g. mary@rofani.co.ke"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Status & Department */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Account Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
                    >
                      <option value="active">Active (Can Log In)</option>
                      <option value="inactive">Inactive (Suspended / On Leave)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Department / Branch</label>
                    <input
                      type="text"
                      placeholder="e.g. Register 1 / Main Shop"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Commission Rate */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Daily Sales Commission Rate (% Pay on Completed Sales)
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

                {/* Security PIN Box */}
                <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                      <span>Security 4-Digit PIN *</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setPin(generateRandomPin())}
                      className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-bold text-[10px] bg-sky-950 border border-sky-800 px-2.5 py-1 rounded-lg transition"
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
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sky-400 font-mono font-black text-lg text-center tracking-widest focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormPin(!showFormPin)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      title={showFormPin ? 'Mask PIN' : 'Reveal PIN'}
                    >
                      {showFormPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    This security PIN is used by the worker to unlock the POS terminal and clock in for shifts.
                  </p>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Administrative Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Morning cashier, trusted keyholder"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Custom Role Title */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Custom Role Title / Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Cashier & Stock Receiver"
                    value={addCustomRoleTitle}
                    onChange={(e) => setAddCustomRoleTitle(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>



                </div>

                {/* Sticky Action Buttons Footer */}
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
                    className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg shadow-sky-600/25 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Save Worker</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 2: EDIT WORKER */}
        {editingUser && (
          <div className="fixed inset-0 z-[125] bg-slate-950/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
            <div className="bg-slate-900 border-0 sm:border sm:border-slate-800 rounded-none sm:rounded-3xl w-full max-w-lg h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
              <div className="sticky top-0 z-20 shrink-0 px-5 sm:px-6 pt-5 pb-3 bg-slate-900/95 backdrop-blur-md flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl">
                    <Edit2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-100 text-base">Edit Worker Profile & Role</h3>
                    <p className="text-[11px] text-slate-400">Modify details, email, permissions &amp; independent PIN</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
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

                {/* Full Name & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Worker Full Name *</label>
                    <input
                      type="text"
                      required
                      value={editingUser.name}
                      onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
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
                          assignedRoles: nextRoles,
                          permissions: { ...combined, ...editingUser.permissions },
                        });
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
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
                      <option value="Custom">Custom Permissions</option>
                    </select>
                  </div>
                </div>

                {/* Account Type & Username */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Account Type</label>
                    <select
                      value={editingUser.accountType || editingUser.role || 'Cashier'}
                      onChange={(e) => setEditingUser({ ...editingUser, accountType: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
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
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Redesigned Assigned Roles & Categorized Permissions */}
                <AssignedRolesPermissionsSection
                  roles={getUserRoles(editingUser)}
                  permissions={getWorkerPermissions(editingUser)}
                  primaryRole={editingUser.role}
                  isOwnerProtected={isProtectedOwnerAccount(editingUser)}
                  canAssignAdmin={effectiveRole === 'Admin'}
                  onChange={({ roles: nextRoles, permissions: nextPerms, primaryRole }) => {
                    setEditingUser({
                      ...editingUser,
                      role: primaryRole,
                      roles: nextRoles,
                      assignedRoles: nextRoles,
                      permissions: nextPerms,
                    });
                  }}
                  onNotify={(msg, type) => showNotification(msg, type || 'info')}
                />

                {/* Phone & Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Phone / Mobile</label>
                    <input
                      type="tel"
                      value={editingUser.phone || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Email Address</label>
                    <input
                      type="email"
                      value={editingUser.email || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Status & Department */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Account Status</label>
                    <select
                      value={editingUser.status || 'active'}
                      onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value as any })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500 font-semibold"
                    >
                      <option value="active">Active (Can Log In)</option>
                      <option value="inactive">Inactive (Suspended / On Leave)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">Department / Branch</label>
                    <input
                      type="text"
                      value={editingUser.department || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, department: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Commission Rate */}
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

                {/* Security PIN */}
                <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                      <span>Security PIN</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setEditingUser({ ...editingUser, pin: generateRandomPin() })}
                      className="text-sky-400 hover:text-sky-300 flex items-center gap-1 font-bold text-[10px] bg-sky-950 border border-sky-800 px-2.5 py-1 rounded-lg transition"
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
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sky-400 font-mono font-black text-lg text-center tracking-widest focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Custom Role Title */}
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Custom Role Title / Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Lead Sales Associate, Shift Supervisor"
                    value={editingUser.customRoleTitle || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, customRoleTitle: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Flexible Roles & Permissions Box */}
                <div className="bg-slate-950 border border-emerald-900/60 p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded-xl">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-200">Flexible Roles & Permissions</div>
                      <div className="text-[11px] text-slate-400">
                        {Object.values(getWorkerPermissions(editingUser)).filter(Boolean).length} / {PERMISSION_DEFINITIONS.length} granular permissions currently active
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAdjustingPermissionsUser(editingUser);
                      setEditingUser(null);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl transition flex items-center gap-1.5 shadow-md shadow-emerald-600/20"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Customize {PERMISSION_DEFINITIONS.length} Roles</span>
                  </button>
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
                    className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold px-5 py-2.5 rounded-xl shadow-lg shadow-sky-600/25 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 3: DELETE WORKER CONFIRMATION DIALOG */}
        {deleteTargetUser && (
          <div className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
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
                  <p className="text-xs text-rose-400 font-medium">Permanent Removal Confirmation</p>
                </div>
              </div>

              {/* Target Worker Summary */}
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
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Security PIN:</span>
                  <span className="text-sky-400 font-mono font-bold">••••</span>
                </div>
              </div>

              {/* Warnings and Guardrails */}
              {users.length <= 1 ? (
                <div className="bg-rose-950/60 border border-rose-800 p-3 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Cannot delete:</strong> This is the only worker account in the system. At least one user is required to operate the terminal.
                  </span>
                </div>
              ) : deleteTargetUser.role === 'Admin' && users.filter((u) => u.role === 'Admin').length <= 1 ? (
                <div className="bg-rose-950/60 border border-rose-800 p-3 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Cannot delete:</strong> {deleteTargetUser.name} is the last remaining Administrator. Promote another staff member to Admin before deleting this account.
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
                        <strong>Note:</strong> You are currently logged in as this user. Deleting will automatically switch your active session to another administrator.
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    This will remove their login PIN and revoke access to the POS terminal. Historical transactions and attendance logs will remain preserved.
                  </p>
                </div>
              )}

              {/* Dialog Actions */}
              <div className="pt-2 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-800 text-slate-300 hover:text-white transition text-xs font-semibold"
                >
                  Cancel
                </button>
                {users.length > 1 && !(deleteTargetUser.role === 'Admin' && users.filter((u) => u.role === 'Admin').length <= 1) && (
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold px-5 py-2 rounded-xl shadow-lg shadow-rose-600/25 transition text-xs flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Yes, Permanently Delete</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODAL 4: PRINT WORKER CREDENTIAL CARD */}
        {printedUser && (
          <div className="fixed inset-0 z-[130] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 pb-24 sm:pb-4 overflow-y-auto">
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

              {/* Printable Slip Box */}
              <div className="bg-white text-slate-900 p-5 rounded-2xl space-y-3 font-mono text-center shadow-inner border border-slate-200">
                <div className="border-b pb-2 border-slate-300">
                  <div className="font-black text-sm uppercase tracking-wider text-slate-900">ROFANI POS</div>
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

        {/* MODAL 5: FLEXIBLE WORKER ROLES & PERMISSIONS MODAL */}
        {adjustingPermissionsUser && (
          <FlexibleWorkerPermissionsModal
            isOpen={!!adjustingPermissionsUser}
            onClose={() => setAdjustingPermissionsUser(null)}
            worker={adjustingPermissionsUser}
            onUpdateWorker={(updatedWorker) => {
              onUpdateUser(updatedWorker);
              setAdjustingPermissionsUser(null);
              showNotification(`Updated flexible roles & permissions for "${updatedWorker.name}" successfully!`, 'success');
            }}
            currentLoggedInUser={currentUser}
          />
        )}

      </div>
    </div>
  );
};
