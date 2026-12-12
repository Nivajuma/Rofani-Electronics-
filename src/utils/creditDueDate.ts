import { Customer, Transaction } from '../types';

export interface DueDateStatusInfo {
  hasDueDate: boolean;
  isOverdue: boolean;
  isDueToday: boolean;
  daysOverdue: number;
  daysRemaining: number;
  formattedDate: string;
  badgeText: string;
  reminderDuePhrase: string;
}

export interface CustomerCreditDueInfo {
  dueDate?: string;
  dueTime?: string;
  status: DueDateStatusInfo;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const toLocalYmd = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

export const getTodayYmd = (): string => toLocalYmd(new Date());

export const parseLocalYmd = (ymd?: string | null): Date | null => {
  if (!ymd || typeof ymd !== 'string') return null;
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return new Date(year, month - 1, day, 0, 0, 0, 0);
};

export const addDaysYmd = (days: number, baseDate?: Date | string): string => {
  let d: Date;
  if (typeof baseDate === 'string') {
    d = parseLocalYmd(baseDate) || new Date();
  } else if (baseDate instanceof Date) {
    d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  } else {
    const now = new Date();
    d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  d.setDate(d.getDate() + Math.round(days));
  return toLocalYmd(d);
};

export const formatDueTimeDisplay = (dueTime?: string | null): string => {
  if (!dueTime || typeof dueTime !== 'string') return '';
  const match = dueTime.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return dueTime.trim();
  const hours24 = Number(match[1]);
  const mins = Number(match[2]);
  if (hours24 < 0 || hours24 > 23 || mins < 0 || mins > 59) return dueTime.trim();
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${pad2(mins)} ${suffix}`;
};

export const formatDueDateDisplay = (dueDate?: string | null, dueTime?: string | null): string => {
  const parsed = parseLocalYmd(dueDate);
  if (!parsed) return (dueDate || '').trim();
  const datePart = parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = formatDueTimeDisplay(dueTime);
  return timePart ? `${datePart} at ${timePart}` : datePart;
};

export const getDueDateStatus = (
  dueDate?: string | null,
  dueTime?: string | null,
  balanceDue?: number
): DueDateStatusInfo => {
  const cleanDate = typeof dueDate === 'string' ? dueDate.trim() : '';
  const cleanTime = typeof dueTime === 'string' ? dueTime.trim() : '';
  const formattedDate = cleanDate ? formatDueDateDisplay(cleanDate, cleanTime) : '';
  const parsedDue = parseLocalYmd(cleanDate);

  if (!parsedDue) {
    return {
      hasDueDate: false,
      isOverdue: false,
      isDueToday: false,
      daysOverdue: 0,
      daysRemaining: 0,
      formattedDate: '',
      badgeText: '',
      reminderDuePhrase: 'as soon as possible',
    };
  }

  // Settled invoices are never flagged overdue
  if (typeof balanceDue === 'number' && balanceDue <= 0) {
    return {
      hasDueDate: true,
      isOverdue: false,
      isDueToday: false,
      daysOverdue: 0,
      daysRemaining: 0,
      formattedDate,
      badgeText: `Due ${formattedDate}`,
      reminderDuePhrase: formattedDate,
    };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const diffDays = Math.round((parsedDue.getTime() - todayStart.getTime()) / 86400000);

  let isOverdue = diffDays < 0;
  let isDueToday = diffDays === 0;

  if (diffDays === 0 && cleanTime) {
    const match = cleanTime.match(/^(\d{1,2}):(\d{2})/);
    if (match) {
      const dueMoment = new Date(
        parsedDue.getFullYear(),
        parsedDue.getMonth(),
        parsedDue.getDate(),
        Number(match[1]),
        Number(match[2]),
        0,
        0
      );
      if (now.getTime() > dueMoment.getTime()) {
        isOverdue = true;
        isDueToday = false;
      }
    }
  }

  const daysOverdue = isOverdue ? Math.max(0, -diffDays) : 0;
  const daysRemaining = !isOverdue ? Math.max(0, diffDays) : 0;

  let badgeText = '';
  if (isOverdue) {
    badgeText = daysOverdue === 0
      ? 'OVERDUE (Time Passed)'
      : daysOverdue === 1
      ? 'OVERDUE 1d'
      : `OVERDUE ${daysOverdue}d`;
  } else if (isDueToday) {
    badgeText = cleanTime ? `DUE TODAY ${formatDueTimeDisplay(cleanTime)}` : 'DUE TODAY';
  } else if (daysRemaining === 1) {
    badgeText = 'Due Tomorrow';
  } else {
    badgeText = `Due in ${daysRemaining}d`;
  }

  const reminderDuePhrase = isOverdue
    ? daysOverdue > 0
      ? `${formattedDate} (OVERDUE by ${daysOverdue} day${daysOverdue === 1 ? '' : 's'})`
      : `${formattedDate} (OVERDUE)`
    : isDueToday
    ? `${formattedDate} (Due TODAY)`
    : formattedDate;

  return {
    hasDueDate: true,
    isOverdue,
    isDueToday,
    daysOverdue,
    daysRemaining,
    formattedDate,
    badgeText,
    reminderDuePhrase,
  };
};

export const resolveCustomerCreditDueInfo = (
  customer: Customer | null | undefined,
  transactions: Transaction[] = []
): CustomerCreditDueInfo => {
  if (!customer) {
    return { status: getDueDateStatus(undefined, undefined, 0) };
  }

  const isWalkIn =
    customer.id === 'cust-walkin' ||
    customer.name.trim().toLowerCase() === 'walk-in customer';

  const customerBalance = Number(customer.currentBalanceDue ?? customer.debtBalance ?? 0);

  if (isWalkIn && customerBalance <= 0) {
    return { status: getDueDateStatus(undefined, undefined, 0) };
  }

  const custNameLower = customer.name.trim().toLowerCase();
  const custPhoneClean = (customer.phone || '').replace(/\D/g, '').slice(-9);

  const unpaidDatedTxs = transactions
    .filter((tx) => {
      if ((tx.balanceDue || 0) <= 0 || !tx.dueDate) return false;
      if (tx.customerId && tx.customerId === customer.id) return true;
      if (tx.customerName && tx.customerName.trim().toLowerCase() === custNameLower) return true;
      if (custPhoneClean.length >= 9 && tx.customerPhone) {
        const txPhoneClean = tx.customerPhone.replace(/\D/g, '').slice(-9);
        if (txPhoneClean === custPhoneClean) return true;
      }
      return false;
    })
    .sort((a, b) => {
      const dateCmp = String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.dueTime || '').localeCompare(String(b.dueTime || ''));
    });

  if (unpaidDatedTxs.length > 0) {
    const earliest = unpaidDatedTxs[0];
    return {
      dueDate: earliest.dueDate,
      dueTime: earliest.dueTime,
      status: getDueDateStatus(earliest.dueDate, earliest.dueTime, earliest.balanceDue),
    };
  }

  if (customerBalance > 0 && customer.creditDueDate) {
    return {
      dueDate: customer.creditDueDate,
      dueTime: customer.creditDueTime,
      status: getDueDateStatus(customer.creditDueDate, customer.creditDueTime, customerBalance),
    };
  }

  return {
    status: getDueDateStatus(undefined, undefined, customerBalance),
  };
};
