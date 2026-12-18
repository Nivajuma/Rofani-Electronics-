import React, { useState, useEffect } from 'react';
import { UserCheck, Clock, CheckCircle2, AlertCircle, Calendar, Plus, User, FileSpreadsheet, Award, Percent, CreditCard, Users, BarChart3, ArrowUpRight, Wallet, Share2, Copy, Check, MessageCircle } from 'lucide-react';
import { AttendanceRecord, User as Employee, Transaction, StaffCommissionPayout, WorkerLoan, WorkerLoanRepayment, WorkerSalaryPayout, Expense } from '../../types';
import { StaffCommissionView } from './StaffCommissionView';
import { WorkerLoansView } from './WorkerLoansView';
import { WorkerDirectoryView } from './WorkerDirectoryView';
import { StaffPerformanceDashboard } from './StaffPerformanceDashboard';
import { WorkerPayrollView } from './WorkerPayrollView';
import { WorkersWagesCommissionsReport } from './WorkersWagesCommissionsReport';
import { safeGetJSON, safeSetJSON } from '../../utils/safeStorage';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  useExportShareLock,
  downloadBlobFile,
  triggerNativeOrWhatsAppShare,
} from '../../utils/useExportShareLock';
import { HeaderDownloadButton, DownloadAsModal } from '../Common/DownloadAsModal';
import {
  buildWorkerInviteUrl,
  buildWorkerInviteWhatsAppHref,
} from '../../utils/staffInvite';
import { syncAllWorkersToCloudAccess } from '../../lib/cloudSync';
import { isClientDemoScope, isUnauthenticatedScope } from '../../utils/tenantScope';
import { isShopOwnerRole } from '../../utils/permissions';

interface AttendanceViewProps {
  attendanceRecords: AttendanceRecord[];
  allUsers: Employee[];
  currentUser: Employee;
  transactions: Transaction[];
  commissionPayouts: StaffCommissionPayout[];
  workerLoans: WorkerLoan[];
  onClockIn: (record: AttendanceRecord) => void;
  onClockOut: (recordId: string, clockOutTime: string) => void;
  onPayCommission: (payout: StaffCommissionPayout) => void;
  onUpdateUserCommissionRate?: (userId: string, rate: number) => void;
  onUpdateUserCommissionSettings?: (userId: string, settings: Partial<Employee>) => void;
  onReattributeSale?: (txId: string, salesRepId: string, salesRepName: string) => void;
  onIssueLoan: (loan: WorkerLoan) => void;
  onRepayLoan: (loanId: string, repayment: WorkerLoanRepayment) => void;
  onUpdateLoanStatus?: (loanId: string, status: WorkerLoan['status']) => void;
  onAddUser?: (newUser: Employee) => void;
  onUpdateUser?: (updatedUser: Employee) => void;
  onDeleteUser?: (userId: string) => void;
  onOpenStaffModal?: () => void;
  salaryPayouts?: WorkerSalaryPayout[];
  onPaySalary?: (payout: WorkerSalaryPayout) => void;
  onUpdateUserSalarySettings?: (userId: string, settings: Partial<Employee>) => void;
  expenses?: Expense[];
  onAddExpense?: (expense: Expense) => void;
  storeName?: string;
  activeStoreId?: string;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  attendanceRecords,
  allUsers,
  currentUser,
  transactions,
  commissionPayouts,
  workerLoans,
  onClockIn,
  onClockOut,
  onPayCommission,
  onUpdateUserCommissionRate,
  onUpdateUserCommissionSettings,
  onReattributeSale,
  onIssueLoan,
  onRepayLoan,
  onUpdateLoanStatus,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onOpenStaffModal,
  salaryPayouts = [],
  onPaySalary,
  onUpdateUserSalarySettings,
  expenses = [],
  onAddExpense,
  storeName,
  activeStoreId,
}) => {
  const isShopOwner = isShopOwnerRole(currentUser);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [copiedWorkerInvite, setCopiedWorkerInvite] = useState(false);
  const { activeAction: exportAction, isBusy: isExportBusy, runLockedAction } = useExportShareLock();
  const VALID_ATTENDANCE_TABS = ['attendance', 'performance', 'workers', 'commission', 'payroll', 'wages_commissions', 'loans'] as const;
  type AttendanceTab = (typeof VALID_ATTENDANCE_TABS)[number];

  const [activeTab, setActiveTab] = useState<AttendanceTab>(() => {
    const saved = safeGetJSON<AttendanceTab>('retail_pos_attendance_tab', 'attendance', (val) =>
      VALID_ATTENDANCE_TABS.includes(val)
    );
    return isShopOwner ? saved : 'attendance';
  });
  useEffect(() => {
    if (!isShopOwner && activeTab !== 'attendance') {
      setActiveTab('attendance');
      return;
    }
    safeSetJSON('retail_pos_attendance_tab', activeTab);
  }, [activeTab, isShopOwner]);

  const [selectedDate, setSelectedDate] = useState(() =>
    safeGetJSON<string>('retail_pos_attendance_date', new Date().toISOString().slice(0, 10), (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_attendance_date', selectedDate);
  }, [selectedDate]);
  const [showClockModal, setShowClockModal] = useState<boolean>(() =>
    safeGetJSON<boolean>('retail_pos_attendance_show_clock_modal', false, (val) => typeof val === 'boolean')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_attendance_show_clock_modal', showClockModal);
  }, [showClockModal]);

  // New manual attendance entry state
  const [selectedStaffId, setSelectedStaffId] = useState<string>(() =>
    safeGetJSON<string>('retail_pos_attendance_staff_id', allUsers[0]?.id || '', (val) => typeof val === 'string')
  );
  useEffect(() => {
    safeSetJSON('retail_pos_attendance_staff_id', selectedStaffId);
  }, [selectedStaffId]);
  const [clockInTime, setClockInTime] = useState('08:00');
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceRecord['status']>('Present');
  const [attendanceNotes, setAttendanceNotes] = useState('');

  // Today's attendance record for current user
  const todayStr = new Date().toISOString().slice(0, 10);
  const myTodayRecord = attendanceRecords.find(
    (a) => a.employeeId === currentUser.id && a.date === todayStr
  );

  const filteredRecords = attendanceRecords.filter((a) => a.date === selectedDate);

  // Quick Clock In current user
  const handleMyClockIn = () => {
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const status = now.getHours() >= 9 ? 'Late' : 'Present';

    const record: AttendanceRecord = {
      id: `att-${Date.now()}`,
      employeeId: currentUser.id,
      employeeName: currentUser.name,
      role: currentUser.role,
      date: todayStr,
      clockInTime: timeStr,
      status,
      notes: 'Self clock-in via POS'
    };

    onClockIn(record);
  };

  // Quick Clock Out current user
  const handleMyClockOut = () => {
    if (!myTodayRecord) return;
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    onClockOut(myTodayRecord.id, timeStr);
  };

  // Manual Staff Clock In submit
  const handleManualStaffClockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const staff = allUsers.find((u) => u.id === selectedStaffId);
    if (!staff) return;

    const record: AttendanceRecord = {
      id: `att-${Date.now()}`,
      employeeId: staff.id,
      employeeName: staff.name,
      role: staff.role,
      date: selectedDate,
      clockInTime,
      status: attendanceStatus,
      notes: attendanceNotes
    };

    onClockIn(record);
    setShowClockModal(false);
    setAttendanceNotes('');
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-6 space-y-6 print:max-w-none print:p-0 print:space-y-4">
      {/* View Switcher Tabs */}
      <div className="print:hidden flex bg-slate-900 p-1.5 rounded-2xl border border-slate-800 w-full sm:w-fit gap-2 shadow-md flex-wrap">
        <button
          onClick={() => setActiveTab('attendance')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'attendance'
              ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Shift Register & Clock-Ins</span>
        </button>

        {isShopOwner && (
          <>
            <button
              onClick={() => setActiveTab('performance')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'performance'
                  ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-lg shadow-sky-600/30 ring-1 ring-sky-400'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-sky-400" />
              <span>Staff Performance Dashboard</span>
              <span className="bg-sky-950 text-sky-300 border border-sky-800 text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold">
                Charts
              </span>
            </button>

            <button
              onClick={() => setActiveTab('commission')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'commission'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Award className="w-4 h-4 text-amber-400" />
              <span>Worker Daily Sales Commission (% Pay)</span>
            </button>

            <button
              onClick={() => setActiveTab('payroll')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'payroll'
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Wallet className="w-4 h-4 text-emerald-300" />
              <span>Salaries &amp; Wages Payroll</span>
            </button>

            <button
              onClick={() => setActiveTab('wages_commissions')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'wages_commissions'
                  ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-sky-300" />
              <span>Wages &amp; Commissions Report</span>
            </button>

            <button
              onClick={() => setActiveTab('loans')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'loans'
                  ? 'bg-emerald-600 text-slate-950 font-extrabold shadow-lg shadow-emerald-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <span>Worker Loans & Advances 💳</span>
            </button>

            <button
              onClick={() => setActiveTab('workers')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'workers'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4 text-purple-300" />
              <span>Worker Directory & Manage</span>
              <span className="bg-purple-950 text-purple-300 border border-purple-800 text-[10px] px-1.5 py-0.2 rounded-full font-mono">
                {allUsers.length}
              </span>
            </button>
          </>
        )}
      </div>

      {isShopOwner && (() => {
        const cleanStoreId = (activeStoreId || '').trim();
        const canShareStoreWorkerLink =
          Boolean(cleanStoreId) &&
          !isClientDemoScope(cleanStoreId) &&
          !isUnauthenticatedScope(cleanStoreId);
        if (!canShareStoreWorkerLink) return null;
        const resolvedShopName = (storeName || 'Rofani Shop').trim() || 'Rofani Shop';
        const workerInviteUrl = buildWorkerInviteUrl({
          storeId: cleanStoreId,
          storeName: resolvedShopName,
        });
        const whatsAppHref = buildWorkerInviteWhatsAppHref({
          storeName: resolvedShopName,
          inviteUrl: workerInviteUrl,
        });
        const handleSyncWorkersBeforeShare = () => {
          void syncAllWorkersToCloudAccess(allUsers, cleanStoreId);
        };
        const handleCopyWorkerLink = () => {
          handleSyncWorkersBeforeShare();
          if (typeof navigator !== 'undefined' && navigator.clipboard) {
            navigator.clipboard.writeText(workerInviteUrl).catch(() => {});
          }
          setCopiedWorkerInvite(true);
          setTimeout(() => setCopiedWorkerInvite(false), 2600);
        };
        return (
          <div className="print:hidden bg-slate-900 border border-sky-500/35 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-md">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                <Share2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  Share Worker / Cashier Access Link
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Workers open this link to join <strong className="text-slate-200">{resolvedShopName}</strong> directly with their Gmail or 4-digit Staff PIN (no trial store created).
                </p>
                <div className="text-[11px] font-mono text-sky-300 truncate max-w-xl">
                  {workerInviteUrl}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyWorkerLink}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                {copiedWorkerInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied Worker Link</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-sky-400" />
                    <span>Copy Worker Link</span>
                  </>
                )}
              </button>
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleSyncWorkersBeforeShare}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Share via WhatsApp</span>
              </a>
            </div>
          </div>
        );
      })()}

      {isShopOwner && activeTab === 'performance' ? (
        <StaffPerformanceDashboard
          allUsers={allUsers}
          transactions={transactions}
          attendanceRecords={attendanceRecords}
          commissionPayouts={commissionPayouts}
          currentUser={currentUser}
          onNavigateToTab={(tab) => setActiveTab(tab)}
        />
      ) : isShopOwner && activeTab === 'workers' ? (
        <WorkerDirectoryView
          allUsers={allUsers}
          currentUser={currentUser}
          onAddUser={onAddUser}
          onUpdateUser={onUpdateUser}
          onDeleteUser={onDeleteUser}
          onOpenStaffModal={onOpenStaffModal}
          transactions={transactions}
          attendanceRecords={attendanceRecords}
          workerLoans={workerLoans}
          storeName={storeName}
          activeStoreId={activeStoreId}
        />
      ) : isShopOwner && activeTab === 'loans' ? (
        <WorkerLoansView
          loans={workerLoans}
          allUsers={allUsers}
          currentUser={currentUser}
          onIssueLoan={onIssueLoan}
          onRepayLoan={onRepayLoan}
          onUpdateLoanStatus={onUpdateLoanStatus}
        />
      ) : isShopOwner && activeTab === 'payroll' ? (
        <WorkerPayrollView
          allUsers={allUsers}
          currentUser={currentUser}
          attendanceRecords={attendanceRecords}
          workerLoans={workerLoans}
          salaryPayouts={salaryPayouts}
          onPaySalary={(payout) => onPaySalary?.(payout)}
          onUpdateUserSalarySettings={onUpdateUserSalarySettings || onUpdateUserCommissionSettings}
        />
      ) : isShopOwner && activeTab === 'wages_commissions' ? (
        <WorkersWagesCommissionsReport
          allUsers={allUsers}
          transactions={transactions}
          expenses={expenses}
          salaryPayouts={salaryPayouts}
          commissionPayouts={commissionPayouts}
          storeName={storeName}
          activeStoreId={activeStoreId}
          onAddExpense={onAddExpense}
        />
      ) : isShopOwner && activeTab === 'commission' ? (
        <StaffCommissionView
          transactions={transactions}
          allUsers={allUsers}
          currentUser={currentUser}
          commissionPayouts={commissionPayouts}
          workerLoans={workerLoans}
          onPayCommission={onPayCommission}
          onUpdateUserCommissionRate={onUpdateUserCommissionRate}
          onUpdateUserCommissionSettings={onUpdateUserCommissionSettings}
          onReattributeSale={onReattributeSale}
        />
      ) : (
        <>
          {/* Top Banner & Quick Clock In Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-sky-950 border border-sky-800 text-sky-400 rounded-xl">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-lg text-slate-100">Staff Attendance & Shift Log</h2>
            <p className="text-xs text-slate-400">
              Track employee clock-ins, shift hours, tardiness, and monthly work registers
            </p>
          </div>
        </div>

        {/* Current Active User Clock-in Action Card */}
        <div className="bg-slate-950 border border-slate-800 p-3 rounded-xl flex items-center gap-3 text-xs">
          <div className="text-right">
            <div className="font-semibold text-slate-200">{currentUser.name}</div>
            <div className="text-[10px] text-slate-400">
              {myTodayRecord
                ? `Clocked In: ${myTodayRecord.clockInTime} ${myTodayRecord.clockOutTime ? `| Out: ${myTodayRecord.clockOutTime}` : ''}`
                : 'Not Clocked In Today'}
            </div>
          </div>

          {!myTodayRecord ? (
            <button
              onClick={handleMyClockIn}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-2 rounded-lg text-xs transition flex items-center gap-1"
            >
              <Clock className="w-4 h-4" /> Clock In
            </button>
          ) : !myTodayRecord.clockOutTime ? (
            <button
              onClick={handleMyClockOut}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold px-3 py-2 rounded-lg text-xs transition flex items-center gap-1"
            >
              <Clock className="w-4 h-4" /> Clock Out
            </button>
          ) : (
            <span className="bg-slate-800 text-slate-400 px-3 py-1.5 rounded-lg font-semibold">
              Shift Complete
            </span>
          )}
        </div>
      </div>

      {/* Quick Jump Callout to Staff Performance Dashboard (Owner/Admin only) */}
      {isShopOwner && (
        <div className="bg-gradient-to-r from-slate-900 via-sky-950/30 to-indigo-950/30 border border-sky-900/40 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/20 text-sky-400 rounded-xl border border-sky-500/30">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <span>Staff Performance Dashboard</span>
                <span className="text-[10px] bg-sky-950 text-sky-300 border border-sky-800 px-1.5 py-0.2 rounded font-mono font-bold">Bar Charts</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Visualize sales volume generated, commissions earned, and shift attendance reliability for each worker side-by-side.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('performance')}
            className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-md shadow-sky-600/25 shrink-0 cursor-pointer"
          >
            <span>View Performance Charts</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Date Filter & Log Manual Attendance Button */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Calendar className="w-4 h-4 text-sky-400" />
          <span className="text-slate-400 font-semibold">Select Log Date:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-200 px-3 py-1.5 rounded-xl font-mono focus:outline-none"
          />
        </div>

        <button
          onClick={() => setShowClockModal(true)}
          className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-4 py-2 rounded-xl transition flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Log Staff Attendance Record
        </button>
      </div>

      {/* Attendance Log Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 bg-slate-950/40 flex items-center justify-between gap-2">
          <span className="font-bold text-sm text-slate-200">
            Attendance Log for {selectedDate}
          </span>
          {isShopOwner && (
            <HeaderDownloadButton
              onClick={() => setIsDownloadModalOpen(true)}
              isBusy={isExportBusy}
            />
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3.5">Employee Name</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5 text-center">Clock In Time</th>
                <th className="p-3.5 text-center">Clock Out Time</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5">Remarks / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No attendance logs recorded for {selectedDate}.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/50 transition">
                    <td className="p-3.5 font-bold text-slate-100">{rec.employeeName}</td>

                    <td className="p-3.5">
                      <span className="bg-slate-800 border border-slate-700 text-slate-300 px-2 py-0.5 rounded text-[10px] font-mono">
                        {rec.role}
                      </span>
                    </td>

                    <td className="p-3.5 text-center font-mono font-bold text-sky-400">
                      {rec.clockInTime}
                    </td>

                    <td className="p-3.5 text-center font-mono text-slate-300">
                      {rec.clockOutTime || '--:--'}
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          rec.status === 'Present'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : rec.status === 'Late'
                            ? 'bg-amber-950 text-amber-400 border border-amber-800'
                            : rec.status === 'Absent'
                            ? 'bg-red-950 text-red-400 border border-red-800'
                            : 'bg-indigo-950 text-indigo-400 border border-indigo-800'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>

                    <td className="p-3.5 text-slate-400 text-[11px] italic">
                      {rec.notes || 'Normal Shift'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: LOG MANUAL ATTENDANCE */}
      {showClockModal && (
        <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 pb-24 sm:pb-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl p-5 space-y-4 text-slate-100 my-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-200">Log Staff Attendance</h3>
              <button onClick={() => setShowClockModal(false)} className="p-1 text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleManualStaffClockInSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Select Employee *</label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Clock In Time *</label>
                <input
                  type="time"
                  required
                  value={clockInTime}
                  onChange={(e) => setClockInTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Attendance Status</label>
                <select
                  value={attendanceStatus}
                  onChange={(e) => setAttendanceStatus(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Half-Day">Half-Day</option>
                  <option value="Absent">Absent</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Notes / Reason</label>
                <input
                  type="text"
                  placeholder="e.g. Traffic delay, approved leave"
                  value={attendanceNotes}
                  onChange={(e) => setAttendanceNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowClockModal(false)}
                  className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl"
                >
                  Cancel
                </button>
                <button type="submit" className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2 rounded-xl">
                  Save Attendance Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}

      <DownloadAsModal
        isOpen={isShopOwner && isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        subtitle={`Attendance Log • ${selectedDate}`}
        activeAction={exportAction}
        isBusy={isExportBusy}
        onExportExcel={() =>
          runLockedAction('excel', () => {
            const headers = ['Date', 'Employee Name', 'Role', 'Clock In', 'Clock Out', 'Status', 'Notes'];
            const rows = filteredRecords.map((r) => [
              selectedDate,
              r.employeeName,
              r.role,
              r.clockInTime || '--:--',
              r.clockOutTime || '--:--',
              r.status,
              r.notes || 'Normal Shift',
            ]);
            const csv = [headers, ...rows]
              .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
              .join('\n');
            downloadBlobFile(csv, `Attendance_Log_${selectedDate}.csv`);
          })
        }
        onExportPdf={() =>
          runLockedAction('pdf', () => {
            const doc = new jsPDF();
            doc.setFillColor(15, 23, 42);
            doc.rect(0, 0, 210, 26, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(`${(storeName || 'ROFANI POS').toUpperCase()} — ATTENDANCE LOG`, 14, 12);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(203, 213, 225);
            doc.text(`Date: ${selectedDate} | Records: ${filteredRecords.length}`, 14, 20);
            autoTable(doc, {
              startY: 32,
              head: [['Employee', 'Role', 'Clock In', 'Clock Out', 'Status', 'Notes']],
              body: filteredRecords.map((r) => [
                r.employeeName,
                r.role,
                r.clockInTime || '--:--',
                r.clockOutTime || '--:--',
                r.status,
                r.notes || 'Normal Shift',
              ]),
              theme: 'striped',
              headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
              styles: { fontSize: 8.5, cellPadding: 2.5 },
            });
            doc.save(`Attendance_Log_${selectedDate}.pdf`);
          })
        }
        onShare={() =>
          runLockedAction('share', async () => {
            const lines = filteredRecords
              .slice(0, 15)
              .map((r) => `• ${r.employeeName} (${r.status}): ${r.clockInTime}${r.clockOutTime ? `–${r.clockOutTime}` : ''}`)
              .join('\n');
            const text = `*Attendance Log (${selectedDate})*\nStaff Logged: ${filteredRecords.length}${lines ? `\n\n${lines}` : ''}`;
            await triggerNativeOrWhatsAppShare({ title: `Attendance Log - ${selectedDate}`, text });
          })
        }
      />
    </div>
  );
};
