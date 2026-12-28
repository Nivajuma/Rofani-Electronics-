import { Role, User, WorkerFinancialPermissions, WorkerPermissions } from '../types';

export type TabKey =
  | 'pos'
  | 'inventory'
  | 'purchasing'
  | 'stocktake'
  | 'contacts'
  | 'cashmanagement'
  | 'cashinhand'
  | 'bankaccounts'
  | 'expenses'
  | 'attendance'
  | 'reports'
  | 'mysales'
  | 'onlinestore'
  | 'onlineorders'
  | 'settings'
  | 'auditlogs'
  | 'menu'
  | 'about';

export const OWNER_ONLY_FINANCIAL_TABS = new Set<TabKey>([
  'reports',
  'cashinhand',
  'cashmanagement',
  'bankaccounts',
  'expenses',
]);

export function isOwnerOnlyFinancialTab(tab: TabKey | string): boolean {
  return OWNER_ONLY_FINANCIAL_TABS.has(tab as TabKey);
}

export interface FinancialPermissionDefinition {
  key: keyof WorkerFinancialPermissions;
  group: 'financial_reports' | 'expense_controls' | 'suppliers_import';
  label: string;
  description: string;
  defaultValue: boolean;
}

export const DEFAULT_FINANCIAL_PERMISSIONS: WorkerFinancialPermissions = {
  canViewOwnSales: true,
  canViewTodaySales: true,
  canViewTodayShiftTotal: true,
  canViewAllReports: false,
  canViewPreviousSales: false,
  canViewAccountBalance: false,
  canViewTotalRevenue: false,
  canViewDateRanges: false,
  canExportReports: false,
  canViewCreditCustomers: false,
  canViewAllSales: false,
  canViewBuyingPrices: false,
  canViewProfitAndMargins: false,
  canViewBankAndTillStatement: false,
  canViewWagesAndCommissions: false,
  canManageExpenses: false,
  canAddDailyExpense: false,
  canViewOwnExpenses: false,
  canViewAllExpenses: false,
  canEditOrDeleteExpenses: false,
  canViewSupplierBills: false,
  canDeleteSupplierBills: false,
  canViewSupplierBalances: false,
  canCreatePurchaseOrders: false,
  canRecordSupplierPayments: false,
  canBulkImportProducts: false,
  canQuickRestock: false,
  canPerformStockCounts: false,
  canViewAllStockLogs: false,
  canApplyDiscounts: false,
  requireReferenceForDigitalSales: false,
};

export const ADMIN_FINANCIAL_PERMISSIONS: WorkerFinancialPermissions = {
  canViewOwnSales: true,
  canViewTodaySales: true,
  canViewTodayShiftTotal: true,
  canViewAllReports: true,
  canViewPreviousSales: true,
  canViewAccountBalance: true,
  canViewTotalRevenue: true,
  canViewDateRanges: true,
  canExportReports: true,
  canViewCreditCustomers: true,
  canViewAllSales: true,
  canViewBuyingPrices: true,
  canViewProfitAndMargins: true,
  canViewBankAndTillStatement: true,
  canViewWagesAndCommissions: true,
  canManageExpenses: true,
  canAddDailyExpense: true,
  canViewOwnExpenses: true,
  canViewAllExpenses: true,
  canEditOrDeleteExpenses: true,
  canViewSupplierBills: true,
  canDeleteSupplierBills: true,
  canViewSupplierBalances: true,
  canCreatePurchaseOrders: true,
  canRecordSupplierPayments: true,
  canBulkImportProducts: true,
  canQuickRestock: true,
  canPerformStockCounts: true,
  canViewAllStockLogs: true,
  canApplyDiscounts: true,
  requireReferenceForDigitalSales: false,
};

export const WORKER_FINANCIAL_PERMISSION_DEFINITIONS: FinancialPermissionDefinition[] = [
  {
    key: 'canViewOwnSales',
    group: 'financial_reports',
    label: 'My Sales & Receipts',
    description: 'Worker sees receipts & items sold by themselves (default: ON).',
    defaultValue: true,
  },
  {
    key: 'canViewTodaySales',
    group: 'financial_reports',
    label: "View Today's Sales",
    description: "Allow viewing today's sales and receipts without entering Store Owner PIN.",
    defaultValue: true,
  },
  {
    key: 'canViewTodayShiftTotal',
    group: 'financial_reports',
    label: 'Today Shift Total (Cash / M-Pesa)',
    description: 'Worker sees their own cash/M-Pesa total for today to balance the till (default: ON).',
    defaultValue: true,
  },
  {
    key: 'requireReferenceForDigitalSales',
    group: 'financial_reports',
    label: 'Require Reference No. for Bank/Mobile Sales',
    description: 'Block checkout until a Reference / Receipt No. is entered for Bank, Cheque, or Mobile / M-Pesa sales (default: OFF).',
    defaultValue: false,
  },
  {
    key: 'canViewAllReports',
    group: 'financial_reports',
    label: 'Access All Reports',
    description: 'Master toggle to open Specialized Report Views (Sale Report, All Transactions, Payment Modes, Discounts).',
    defaultValue: false,
  },
  {
    key: 'canViewPreviousSales',
    group: 'financial_reports',
    label: 'View Previous Sales History',
    description: 'Allow browsing Yesterday, Week, Month, Custom dates, and past daily summaries in Sale Report.',
    defaultValue: false,
  },
  {
    key: 'canViewTotalRevenue',
    group: 'financial_reports',
    label: 'View Total Revenue',
    description: 'Show Total Revenue amounts in reports.',
    defaultValue: false,
  },
  {
    key: 'canViewDateRanges',
    group: 'financial_reports',
    label: 'View Date Ranges & Past Sales',
    description: "Allow changing Start/End dates and browsing previous days' history.",
    defaultValue: false,
  },
  {
    key: 'canExportReports',
    group: 'financial_reports',
    label: 'Export & Download Reports',
    description: 'Show CSV / PDF / Print / Download buttons on report headers.',
    defaultValue: false,
  },
  {
    key: 'canViewCreditCustomers',
    group: 'financial_reports',
    label: 'View Customers on Credit',
    description: 'View credit sales, outstanding balances, and customer debt lists.',
    defaultValue: false,
  },
  {
    key: 'canViewAccountBalance',
    group: 'financial_reports',
    label: 'View Account Balance & Transfers',
    description: 'Show store wallet/till balance card and View & Transfer action.',
    defaultValue: false,
  },
  {
    key: 'canViewAllSales',
    group: 'financial_reports',
    label: 'View All Store Sales',
    description: 'View all workers’ sales and receipts across the store.',
    defaultValue: false,
  },
  {
    key: 'canViewBuyingPrices',
    group: 'financial_reports',
    label: 'View Buying Prices (BP)',
    description: 'See item Buying Price (BP) in inventory and stock-in screens.',
    defaultValue: false,
  },
  {
    key: 'canViewProfitAndMargins',
    group: 'financial_reports',
    label: 'Profit, Margins & Stock Value',
    description: 'Access Bill Wise Profit, Profit Est., P&L, and Stock Value.',
    defaultValue: false,
  },
  {
    key: 'canViewBankAndTillStatement',
    group: 'financial_reports',
    label: 'Bank & Till Statement',
    description: 'Access Bank Statement, Cashflow, and M-Pesa reconciliation.',
    defaultValue: false,
  },
  {
    key: 'canViewWagesAndCommissions',
    group: 'financial_reports',
    label: 'Wages & Commissions Report',
    description: 'Access Workers Wages & Commissions statement.',
    defaultValue: false,
  },
  {
    key: 'canAddDailyExpense',
    group: 'expense_controls',
    label: 'Add Daily Expense',
    description: 'Log new daily shop expenses and petty cash entries.',
    defaultValue: false,
  },
  {
    key: 'canViewOwnExpenses',
    group: 'expense_controls',
    label: 'View Own Expenses',
    description: 'See expenses recorded by this worker only.',
    defaultValue: false,
  },
  {
    key: 'canViewAllExpenses',
    group: 'expense_controls',
    label: 'View All Store Expenses',
    description: 'See every worker’s and store overhead expense entries.',
    defaultValue: false,
  },
  {
    key: 'canEditOrDeleteExpenses',
    group: 'expense_controls',
    label: 'Edit or Delete Expenses',
    description: 'Modify, deduplicate, or delete expense entries (default: OFF).',
    defaultValue: false,
  },
  {
    key: 'canViewSupplierBills',
    group: 'suppliers_import',
    label: 'View Supplier Bills & Items',
    description: 'View supplier bill lists, PO details, and itemized View Items breakdowns.',
    defaultValue: false,
  },
  {
    key: 'canDeleteSupplierBills',
    group: 'suppliers_import',
    label: 'Delete Supplier Bills',
    description: 'Delete supplier bills and purchase order records.',
    defaultValue: false,
  },
  {
    key: 'canViewSupplierBalances',
    group: 'suppliers_import',
    label: 'View Supplier Payables & Balances',
    description: 'Show Received Stock & Bills, Supplier Payables Due, Debit Note Returns, and supplier balances.',
    defaultValue: false,
  },
  {
    key: 'canCreatePurchaseOrders',
    group: 'suppliers_import',
    label: 'Create Purchase Orders',
    description: 'Allow opening Order From Supplier and submitting new purchase orders.',
    defaultValue: false,
  },
  {
    key: 'canRecordSupplierPayments',
    group: 'suppliers_import',
    label: 'Record Payment - Out',
    description: 'Allow recording and saving supplier payments out.',
    defaultValue: false,
  },
  {
    key: 'canBulkImportProducts',
    group: 'suppliers_import',
    label: 'Bulk Import Products (CSV/Sheet)',
    description: 'Allow using Spreadsheet & Bulk Product Importer to import products.',
    defaultValue: false,
  },
  {
    key: 'canQuickRestock',
    group: 'suppliers_import',
    label: 'Allow Quick Restock (+ Stock)',
    description: 'Allow using the + Stock button, quick restock while selling, and stock adjustments in Stock & Inventory.',
    defaultValue: false,
  },
  {
    key: 'canPerformStockCounts',
    group: 'suppliers_import',
    label: 'Perform Stock Counts',
    description: 'Allow opening Stock Count / Physical Count mode and submitting counted quantities.',
    defaultValue: false,
  },
  {
    key: 'canViewAllStockLogs',
    group: 'suppliers_import',
    label: 'View All Workers Stock Logs',
    description: 'View stock count, restock, adjustment, and return logs submitted by all workers in this store.',
    defaultValue: false,
  },
  {
    key: 'canApplyDiscounts',
    group: 'suppliers_import',
    label: 'Apply Discounts at Checkout',
    description: 'Allow applying item or cart discounts on the Sell screen.',
    defaultValue: false,
  },
];

export type FinancialRolePresetId = 'sales_cashier' | 'senior_clerk' | 'store_manager';

export interface FinancialRolePreset {
  id: FinancialRolePresetId;
  label: string;
  description: string;
  permissions: WorkerFinancialPermissions;
}

export const FINANCIAL_ROLE_PRESETS: FinancialRolePreset[] = [
  {
    id: 'sales_cashier',
    label: 'Sales Cashier',
    description: 'Own sales & today shift total only',
    permissions: {
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canViewAllReports: false,
      canViewPreviousSales: false,
      canViewAccountBalance: false,
      canViewTotalRevenue: false,
      canViewDateRanges: false,
      canExportReports: false,
      canViewCreditCustomers: false,
      canViewAllSales: false,
      canViewBuyingPrices: false,
      canViewProfitAndMargins: false,
      canViewBankAndTillStatement: false,
      canViewWagesAndCommissions: false,
      canManageExpenses: false,
      canAddDailyExpense: false,
      canViewOwnExpenses: false,
      canViewAllExpenses: false,
      canEditOrDeleteExpenses: false,
      canViewSupplierBills: false,
      canDeleteSupplierBills: false,
      canViewSupplierBalances: false,
      canCreatePurchaseOrders: false,
      canRecordSupplierPayments: false,
      canBulkImportProducts: false,
      canQuickRestock: false,
      canPerformStockCounts: false,
      canViewAllStockLogs: false,
      canApplyDiscounts: false,
      requireReferenceForDigitalSales: false,
    },
  },
  {
    id: 'senior_clerk',
    label: 'Senior Clerk',
    description: 'Cashier + Add & View Own Expenses',
    permissions: {
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canViewAllReports: false,
      canViewPreviousSales: false,
      canViewAccountBalance: false,
      canViewTotalRevenue: false,
      canViewDateRanges: false,
      canExportReports: false,
      canViewCreditCustomers: false,
      canViewAllSales: false,
      canViewBuyingPrices: false,
      canViewProfitAndMargins: false,
      canViewBankAndTillStatement: false,
      canViewWagesAndCommissions: false,
      canManageExpenses: true,
      canAddDailyExpense: true,
      canViewOwnExpenses: true,
      canViewAllExpenses: false,
      canEditOrDeleteExpenses: false,
      canViewSupplierBills: false,
      canDeleteSupplierBills: false,
      canViewSupplierBalances: false,
      canCreatePurchaseOrders: false,
      canRecordSupplierPayments: false,
      canBulkImportProducts: false,
      canQuickRestock: false,
      canPerformStockCounts: false,
      canViewAllStockLogs: false,
      canApplyDiscounts: false,
      requireReferenceForDigitalSales: false,
    },
  },
  {
    id: 'store_manager',
    label: 'Store Manager',
    description: 'Senior Clerk + View All Sales & All Expenses (profit/bank/wages & edit/delete OFF)',
    permissions: {
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canViewAllReports: false,
      canViewPreviousSales: false,
      canViewAccountBalance: false,
      canViewTotalRevenue: false,
      canViewDateRanges: false,
      canExportReports: false,
      canViewCreditCustomers: false,
      canViewAllSales: true,
      canViewBuyingPrices: false,
      canViewProfitAndMargins: false,
      canViewBankAndTillStatement: false,
      canViewWagesAndCommissions: false,
      canManageExpenses: true,
      canAddDailyExpense: true,
      canViewOwnExpenses: true,
      canViewAllExpenses: true,
      canEditOrDeleteExpenses: false,
      canViewSupplierBills: false,
      canDeleteSupplierBills: false,
      canViewSupplierBalances: false,
      canCreatePurchaseOrders: false,
      canRecordSupplierPayments: false,
      canBulkImportProducts: false,
      canQuickRestock: false,
      canPerformStockCounts: false,
      canViewAllStockLogs: false,
      canApplyDiscounts: false,
      requireReferenceForDigitalSales: false,
    },
  },
];

export interface PermissionDefinition {
  key: keyof WorkerPermissions;
  label: string;
  category: 'sales' | 'stockIns' | 'stockSetup' | 'expenses' | 'other';
  categoryLabel: string;
  description: string;
}

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  // SALES & CHECKOUT
  {
    key: 'canMakeSales',
    label: 'Make Sales',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Ring up POS sales, add items to cart, and process checkout payments.',
  },
  {
    key: 'canManageCustomerOrders',
    label: 'Manage Customer Orders',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Create, edit, cancel, and oversee online and local customer sales orders.',
  },
  {
    key: 'canUpdateSalesOrderStatus',
    label: 'Update Order Status',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Change order lifecycle status between Pending, Preparing, Ready, Delivered, and Cancelled.',
  },
  {
    key: 'canViewTotalSalesAmount',
    label: 'View Total Sales Amount',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'View aggregate daily and period sales totals across POS summaries and financial reports.',
  },
  {
    key: 'canViewManageCustomers',
    label: 'View & Manage Customers',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Access customer profiles, record customer debts, deposits, and credit allowances.',
  },
  {
    key: 'canReprintReceipt',
    label: 'Can Reprint Receipt',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Reprint past customer receipts and invoices from transaction history.',
  },
  {
    key: 'canEnableSalesCommission',
    label: 'Enable Sales Commission',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'View sales performance commission, configure targets, and calculate staff commissions.',
  },

  // STOCK & SUPPLIERS
  {
    key: 'canAddStockIn',
    label: 'Add Stock-In',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Receive incoming stock shipments, restock inventory items, and log purchase bills.',
  },
  {
    key: 'canManageSupplierOrders',
    label: 'Manage Supplier Orders',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Issue purchase orders, track supplier restocking requests, and manage deliveries.',
  },
  {
    key: 'canViewManageSupplies',
    label: 'View & Manage Supplies',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'View supplier directory, vendor contact information, and supplier order histories.',
  },
  {
    key: 'canAddBadStock',
    label: 'Add Bad Stock',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Write off expired, damaged, or defective goods and record inventory shrinkage.',
  },

  // STOCK SETUP
  {
    key: 'canAddNewProducts',
    label: 'Add New Products',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Create new catalog products, input categories, cost prices, and selling prices.',
  },
  {
    key: 'canCreateOffers',
    label: 'Create Offers',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Set up promotional deals, bundle packages, discounts, and flash sales.',
  },
  {
    key: 'canViewStockBalance',
    label: 'Can View Stock Balance',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'See exact available stock quantities and inventory stock valuations.',
  },
  {
    key: 'canViewOutOfStock',
    label: 'View Out-of-Stock Items',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'View low-stock alarms, out-of-stock items, and automated reorder reminders.',
  },
  {
    key: 'canCountUpdateStockBalance',
    label: 'Count & Update Stock Balance',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Perform physical stock-take counting and reconcile system balances with physical inventory.',
  },

  // EXPENSES
  {
    key: 'canAddExpenses',
    label: 'Add Expenses',
    category: 'expenses',
    categoryLabel: 'Expenses, Offers & Entries',
    description: 'Record operating expenses, petty cash outflows, rent, utility bills, and transport costs.',
  },

  // OTHER PERMISSIONS
  {
    key: 'canGiveDiscounts',
    label: 'Give Discounts',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Apply percentage or fixed cash discounts during checkout (up to standard limit unless unlimited).',
  },
  {
    key: 'canGiveUnlimitedDiscounts',
    label: 'Give Unlimited Discounts',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Apply custom discounts above the 10% standard cashier limit without Admin PIN override.',
  },
  {
    key: 'canEditDailyEntries',
    label: 'Edit Daily Entries',
    category: 'other',
    categoryLabel: 'Expenses, Offers & Entries',
    description: 'Modify logged sales, shift notes, payment methods, and cash records for today.',
  },
  {
    key: 'canDeleteDailyEntries',
    label: 'Delete Daily Entries',
    category: 'other',
    categoryLabel: 'Expenses, Offers & Entries',
    description: 'Void or delete today\'s recorded transactions, ledger entries, or sales invoices.',
  },
  {
    key: 'canBackdateEntries',
    label: 'Backdate Entries',
    category: 'other',
    categoryLabel: 'Sales & Checkout',
    description: 'Record sales, expenses, or stock adjustments with a date earlier than today.',
  },
  {
    key: 'canReturnStocks',
    label: 'Return Stocks',
    category: 'other',
    categoryLabel: 'Sales & Checkout',
    description: 'Process customer returns, issue refund payments, and restock returned items.',
  },
  {
    key: 'canGenerateBarcode',
    label: 'Generate QR Codes',
    category: 'other',
    categoryLabel: 'Stock & Suppliers',
    description: 'Auto-generate unique QR codes and batch print sticky product QR labels.',
  },
  {
    key: 'canPreviewReceipt',
    label: 'Preview Receipt',
    category: 'other',
    categoryLabel: 'Sales & Checkout',
    description: 'Preview, download, and reprint thermal 58mm/80mm or standard A4 invoice receipts.',
  },
];

export const DEFAULT_ROLE_WORKER_PERMISSIONS: Record<string, WorkerPermissions> = {
  Admin: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: true,
    canViewManageCustomers: true,
    canReprintReceipt: true,
    canEnableSalesCommission: true,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: true,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: true,
    canGiveDiscounts: true,
    canGiveUnlimitedDiscounts: true,
    canEditDailyEntries: true,
    canDeleteDailyEntries: true,
    canBackdateEntries: true,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: true,
    canViewFinancialReports: true,
    canViewBuyingPricesAndProfit: true,
    canManageExpenses: true,
  },
  Manager: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: true,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: true,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: false,
    canGiveDiscounts: true,
    canGiveUnlimitedDiscounts: true,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: true,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Branch Manager': {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: true,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: true,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: false,
    canGiveDiscounts: true,
    canGiveUnlimitedDiscounts: true,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: true,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  Owner: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: true,
    canViewManageCustomers: true,
    canReprintReceipt: true,
    canEnableSalesCommission: true,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: true,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: true,
    canGiveDiscounts: true,
    canGiveUnlimitedDiscounts: true,
    canEditDailyEntries: true,
    canDeleteDailyEntries: true,
    canBackdateEntries: true,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: true,
    canViewFinancialReports: true,
    canViewBuyingPricesAndProfit: true,
    canManageExpenses: true,
  },
  Cashier: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: false,
    canCountUpdateStockBalance: false,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: false,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  Staff: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: false,
    canCountUpdateStockBalance: false,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: false,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  Attendant: {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: false,
    canCountUpdateStockBalance: false,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: false,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Inventory Staff': {
    canMakeSales: false,
    canManageCustomerOrders: false,
    canUpdateSalesOrderStatus: false,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: false,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: false,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  Storekeeper: {
    canMakeSales: false,
    canManageCustomerOrders: false,
    canUpdateSalesOrderStatus: false,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: false,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: true,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: true,
    canGenerateBarcode: true,
    canPreviewReceipt: false,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Sales Role': {
    canMakeSales: true,
    canManageCustomerOrders: true,
    canUpdateSalesOrderStatus: true,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: true,
    canReprintReceipt: false,
    canEnableSalesCommission: true,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: false,
    canCountUpdateStockBalance: false,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: false,
    canPreviewReceipt: true,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Stock Ins Role': {
    canMakeSales: false,
    canManageCustomerOrders: false,
    canUpdateSalesOrderStatus: false,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: false,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: true,
    canManageSupplierOrders: true,
    canViewManageSupplies: true,
    canAddBadStock: true,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: false,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: true,
    canGenerateBarcode: false,
    canPreviewReceipt: false,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Stock Setup Role': {
    canMakeSales: false,
    canManageCustomerOrders: false,
    canUpdateSalesOrderStatus: false,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: false,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: true,
    canCreateOffers: true,
    canViewStockBalance: true,
    canViewOutOfStock: true,
    canCountUpdateStockBalance: true,
    canAddExpenses: false,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: true,
    canPreviewReceipt: false,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
  'Expenses Role': {
    canMakeSales: false,
    canManageCustomerOrders: false,
    canUpdateSalesOrderStatus: false,
    canViewTotalSalesAmount: false,
    canViewManageCustomers: false,
    canReprintReceipt: false,
    canEnableSalesCommission: false,
    canAddStockIn: false,
    canManageSupplierOrders: false,
    canViewManageSupplies: false,
    canAddBadStock: false,
    canAddNewProducts: false,
    canCreateOffers: false,
    canViewStockBalance: false,
    canViewOutOfStock: false,
    canCountUpdateStockBalance: false,
    canAddExpenses: true,
    canGiveDiscounts: false,
    canGiveUnlimitedDiscounts: false,
    canEditDailyEntries: false,
    canDeleteDailyEntries: false,
    canBackdateEntries: false,
    canReturnStocks: false,
    canGenerateBarcode: false,
    canPreviewReceipt: false,
    canViewOwnSales: true,
    canViewAllSales: false,
    canViewFinancialReports: false,
    canViewBuyingPricesAndProfit: false,
    canManageExpenses: false,
  },
};

export interface RoleConfiguration {
  label: string;
  description: string;
  allowedTabs: TabKey[];
  canManageStaff: boolean;
  canViewStaffPins: boolean;
  canViewGrossProfit: boolean;
  canManageSettings: boolean;
  canDeleteInventory: boolean;
  canEditCostPrices: boolean;
  canAuthorizeDiscounts: boolean;
}

export const ROLE_CONFIGURATIONS: Record<string, RoleConfiguration> = {
  Admin: {
    label: 'Administrator (Owner)',
    description: 'Unrestricted full access to all system operations, financial data, worker PINs, and store configurations.',
    allowedTabs: [
      'pos',
      'inventory',
      'purchasing',
      'stocktake',
      'contacts',
      'cashmanagement',
      'cashinhand',
      'bankaccounts',
      'expenses',
      'attendance',
      'reports',
      'onlinestore',
      'onlineorders',
      'settings',
      'auditlogs',
    ],
    canManageStaff: true,
    canViewStaffPins: true,
    canViewGrossProfit: true,
    canManageSettings: true,
    canDeleteInventory: true,
    canEditCostPrices: true,
    canAuthorizeDiscounts: true,
  },
  Owner: {
    label: 'Shop Owner',
    description: 'Full store owner access to operations, subscription plans, branches, cloud sync, and store settings.',
    allowedTabs: [
      'pos',
      'inventory',
      'purchasing',
      'stocktake',
      'contacts',
      'cashmanagement',
      'cashinhand',
      'bankaccounts',
      'expenses',
      'attendance',
      'reports',
      'onlinestore',
      'onlineorders',
      'settings',
      'auditlogs',
      'menu',
    ],
    canManageStaff: true,
    canViewStaffPins: true,
    canViewGrossProfit: true,
    canManageSettings: true,
    canDeleteInventory: true,
    canEditCostPrices: true,
    canAuthorizeDiscounts: true,
  },
  Manager: {
    label: 'Branch Manager',
    description: 'Oversees daily sales operations, inventory restocking, and staff attendance without financial report or root configuration access.',
    allowedTabs: [
      'pos',
      'inventory',
      'purchasing',
      'stocktake',
      'contacts',
      'attendance',
      'onlinestore',
      'onlineorders',
    ],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: true,
    canEditCostPrices: false,
    canAuthorizeDiscounts: true,
  },
  'Branch Manager': {
    label: 'Branch Manager',
    description: 'Oversees daily sales operations, inventory restocking, and staff attendance without financial report or root configuration access.',
    allowedTabs: [
      'pos',
      'inventory',
      'purchasing',
      'stocktake',
      'contacts',
      'attendance',
      'onlinestore',
      'onlineorders',
    ],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: true,
    canEditCostPrices: false,
    canAuthorizeDiscounts: true,
  },
  Cashier: {
    label: 'Sales Cashier',
    description: 'Operates POS checkout, checks inventory availability, receives payments, and manages customer orders.',
    allowedTabs: ['pos', 'inventory', 'contacts', 'onlineorders'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  Staff: {
    label: 'Shop Staff',
    description: 'Operates permitted daily shop checkout, stock lookup, and customer service.',
    allowedTabs: ['pos', 'inventory', 'contacts', 'onlineorders'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  Attendant: {
    label: 'Shop Attendant',
    description: 'Operates daily POS checkout, item lookup, and customer orders.',
    allowedTabs: ['pos', 'inventory', 'contacts', 'onlineorders'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  'Inventory Staff': {
    label: 'Storekeeper / Inventory Staff',
    description: 'Manages physical warehouse stock, counts, supplier restocking, and item catalog additions.',
    allowedTabs: ['inventory', 'purchasing', 'stocktake', 'contacts'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  Storekeeper: {
    label: 'Storekeeper / Inventory Staff',
    description: 'Manages physical warehouse stock, counts, supplier restocking, and item catalog additions.',
    allowedTabs: ['inventory', 'purchasing', 'stocktake', 'contacts'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  'Sales Role': {
    label: 'Sales Role (POS & Orders)',
    description: 'Can make sales, manage customer orders, update order status, view/manage customers, and sales commission.',
    allowedTabs: ['pos', 'contacts', 'onlineorders'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  'Stock Ins Role': {
    label: 'Stock Ins Role (Receiving & Supplies)',
    description: 'Can add stock in, manage supplier orders, view/manage supplies, and record bad stock.',
    allowedTabs: ['inventory', 'purchasing', 'stocktake', 'contacts'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  'Stock Setup Role': {
    label: 'Stock Setup Role (Catalog & Counting)',
    description: 'Can add new products, create offers, view out of stock, count & update stock balance, and print QR labels.',
    allowedTabs: ['inventory', 'stocktake'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
  'Expenses Role': {
    label: 'Expenses Role (Restricted Operations)',
    description: 'Legacy role constrained to operational POS/inventory tasks; financial expense reports are restricted to Owner/Admin.',
    allowedTabs: ['pos'],
    canManageStaff: false,
    canViewStaffPins: false,
    canViewGrossProfit: false,
    canManageSettings: false,
    canDeleteInventory: false,
    canEditCostPrices: false,
    canAuthorizeDiscounts: false,
  },
};

/**
 * All 21 granular role definitions corresponding to every individual functional capability
 */
export interface GranularRoleInfo {
  role: Role;
  key: keyof WorkerPermissions;
  label: string;
  category: 'sales' | 'stockIns' | 'stockSetup' | 'expenses' | 'other';
  categoryLabel: string;
  description: string;
}

export const ALL_21_GRANULAR_ROLES: GranularRoleInfo[] = [
  {
    role: 'Can make sales',
    key: 'canMakeSales',
    label: 'Make Sales',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Ring up POS sales, add items to cart, and process checkout payments.',
  },
  {
    role: 'Can make / manage customers orders',
    key: 'canManageCustomerOrders',
    label: 'Manage Customer Orders',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Create, edit, cancel, and oversee online and local customer sales orders.',
  },
  {
    role: 'Can update sales order status',
    key: 'canUpdateSalesOrderStatus',
    label: 'Update Order Status',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Change order lifecycle status between Pending, Preparing, Ready, Delivered, and Cancelled.',
  },
  {
    role: 'View total sales amount',
    key: 'canViewTotalSalesAmount',
    label: 'View Total Sales Amount',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'View aggregate daily and period sales totals across POS summaries and reports.',
  },
  {
    role: 'Can view and manage customers',
    key: 'canViewManageCustomers',
    label: 'View & Manage Customers',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Access customer profiles, record customer debts, deposits, and credit allowances.',
  },
  {
    role: 'Can reprint receipt',
    key: 'canReprintReceipt',
    label: 'Can Reprint Receipt',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'Reprint past customer receipts and invoices from transaction history.',
  },
  {
    role: 'Can enable sales commission',
    key: 'canEnableSalesCommission',
    label: 'Enable Sales Commission',
    category: 'sales',
    categoryLabel: 'Sales & Checkout',
    description: 'View sales performance commission, configure targets, and calculate staff commissions.',
  },
  {
    role: 'Can add stock in',
    key: 'canAddStockIn',
    label: 'Add Stock-In',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Receive incoming stock shipments, restock inventory items, and log purchase bills.',
  },
  {
    role: 'Can make/manage orders to suppliers',
    key: 'canManageSupplierOrders',
    label: 'Manage Supplier Orders',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Issue purchase orders, track supplier restocking requests, and manage deliveries.',
  },
  {
    role: 'Can view and manage supplies',
    key: 'canViewManageSupplies',
    label: 'View & Manage Supplies',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'View supplier directory, vendor contact information, and supplier order histories.',
  },
  {
    role: 'Can add bad stock',
    key: 'canAddBadStock',
    label: 'Add Bad Stock',
    category: 'stockIns',
    categoryLabel: 'Stock & Suppliers',
    description: 'Write off expired, damaged, or defective goods and record inventory shrinkage.',
  },
  {
    role: 'Can add new products',
    key: 'canAddNewProducts',
    label: 'Add New Products',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Create new catalog products, input categories, cost prices, and selling prices.',
  },
  {
    role: 'Can creat offers',
    key: 'canCreateOffers',
    label: 'Create Offers',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Set up promotional deals, bundle packages, discounts, and flash sales.',
  },
  {
    role: 'Can view stock balance',
    key: 'canViewStockBalance',
    label: 'Can View Stock Balance',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'View exact stock quantities and inventory stock values.',
  },
  {
    role: 'Can view items out of stock',
    key: 'canViewOutOfStock',
    label: 'View Out-of-Stock Items',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'View low-stock alarms, out-of-stock items, and automated reorder reminders.',
  },
  {
    role: 'Can count and update stock balance',
    key: 'canCountUpdateStockBalance',
    label: 'Count & Update Stock Balance',
    category: 'stockSetup',
    categoryLabel: 'Stock & Suppliers',
    description: 'Perform physical stock-take counting and reconcile system balances with physical inventory.',
  },
  {
    role: 'Can add expenses',
    key: 'canAddExpenses',
    label: 'Add Expenses',
    category: 'expenses',
    categoryLabel: 'Expenses & Guards',
    description: 'Record operating expenses, petty cash outflows, rent, utility bills, and transport costs.',
  },
  {
    role: 'can give discounts',
    key: 'canGiveDiscounts',
    label: 'Give Discounts',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Apply percentage or fixed cash discounts during checkout (up to standard limit).',
  },
  {
    role: 'Can give unlimited discounts',
    key: 'canGiveUnlimitedDiscounts',
    label: 'Give Unlimited Discounts',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Apply discounts above the 10% standard limit without supervisor PIN override.',
  },
  {
    role: 'Can edit daily entries',
    key: 'canEditDailyEntries',
    label: 'Edit Daily Entries',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Modify logged sales, shift notes, payment methods, and cash records for today.',
  },
  {
    role: 'Can delete daily entries',
    key: 'canDeleteDailyEntries',
    label: 'Delete Daily Entries',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Void or delete today\'s recorded transactions, ledger entries, or sales invoices.',
  },
  {
    role: 'Can backdate entries',
    key: 'canBackdateEntries',
    label: 'Backdate Entries',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Record sales, expenses, or stock adjustments with a date earlier than today.',
  },
  {
    role: 'Can return stocks',
    key: 'canReturnStocks',
    label: 'Return Stocks',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Process customer returns, issue refund payments, and restock returned items.',
  },
  {
    role: 'Can generate barcode',
    key: 'canGenerateBarcode',
    label: 'Generate QR Codes',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Auto-generate unique QR codes and batch print sticky product QR labels.',
  },
  {
    role: 'Can preview receipt',
    key: 'canPreviewReceipt',
    label: 'Preview Receipt',
    category: 'other',
    categoryLabel: 'Expenses & Guards',
    description: 'Preview, download, and view thermal 58mm/80mm or standard A4 invoice receipts.',
  },
];

const ROLE_DISPLAY_LABEL_MAP: Record<string, string> = {
  'Admin': 'Admin',
  'Owner': 'Owner',
  'Manager': 'Manager',
  'Cashier': 'Cashier',
  'Staff': 'Staff',
  'Attendant': 'Attendant',
  'Inventory Staff': 'Inventory Staff',
  'Sales Role': 'Sales Role',
  'Stock Ins Role': 'Stock Ins Role',
  'Stock Setup Role': 'Stock Setup',
  'Expenses Role': 'Expenses Role',
  'Can make sales': 'Make Sales',
  'Can make / manage customers orders': 'Manage Customer Orders',
  'Can update sales order status': 'Update Order Status',
  'View total sales amount': 'View Total Sales Amount',
  'Can view and manage customers': 'View & Manage Customers',
  'Can reprint receipt': 'Can Reprint Receipt',
  'Can enable sales commission': 'Enable Sales Commission',
  'Can add stock in': 'Add Stock-In',
  'Can make/manage orders to suppliers': 'Manage Supplier Orders',
  'Can view and manage supplies': 'View & Manage Supplies',
  'Can add bad stock': 'Add Bad Stock',
  'Can add new products': 'Add New Products',
  'Can creat offers': 'Create Offers',
  'Can view stock balance': 'Can View Stock Balance',
  'Can view items out of stock': 'View Out-of-Stock Items',
  'Can count and update stock balance': 'Count & Update Stock Balance',
  'Can add expenses': 'Add Expenses',
  'can give discounts': 'Give Discounts',
  'Can give unlimited discounts': 'Give Unlimited Discounts',
  'Can edit daily entries': 'Edit Daily Entries',
  'Can delete daily entries': 'Delete Daily Entries',
  'Can backdate entries': 'Backdate Entries',
  'Can return stocks': 'Return Stocks',
  'Can generate barcode': 'Generate QR Codes',
  'Can preview receipt': 'Can preview receipt',
  'Can previer receipt': 'Can preview receipt',
};

export function formatRoleDisplayLabel(role: string): string {
  const raw = (role || '').trim();
  if (!raw) return '';
  if (ROLE_DISPLAY_LABEL_MAP[raw]) return ROLE_DISPLAY_LABEL_MAP[raw];
  const lower = raw.toLowerCase();
  const matchedEntry = Object.entries(ROLE_DISPLAY_LABEL_MAP).find(
    ([k]) => k.toLowerCase() === lower
  );
  if (matchedEntry) return matchedEntry[1];
  return raw
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function isProtectedOwnerAccount(user?: User | null): boolean {
  if (!user) return false;
  const email = user.email?.trim().toLowerCase() || '';
  return (
    user.id === 'usr-1' ||
    user.id === 'usr-owner' ||
    email === 'admin@rofani.co.ke' ||
    email === 'nivajuma@gmail.com' ||
    email === 'rofanipos@gmail.com'
  );
}

/**
 * Returns true when the active user is the Shop Owner / Store Admin
 * (Super Admin, paying client store owner, or Admin/Owner terminal role).
 */
export function isShopOwnerRole(user?: User | null): boolean {
  if (!user) return false;
  if (user.isAdmin === true) return true;
  if (isProtectedOwnerAccount(user)) return true;
  const primary = (user.role || '').toString().trim().toLowerCase();
  if (primary === 'admin' || primary === 'owner') return true;
  if (Array.isArray(user.roles)) {
    if (
      user.roles.some((r) => {
        const norm = r?.toString().trim().toLowerCase();
        return norm === 'admin' || norm === 'owner';
      })
    ) {
      return true;
    }
  }
  if (Array.isArray(user.assignedRoles)) {
    if (
      user.assignedRoles.some((r) => {
        const norm = r?.toString().trim().toLowerCase();
        return norm === 'admin' || norm === 'owner';
      })
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly validates a Store Owner PIN (Admin/Owner user PIN or Store Master PIN).
 * Does NOT accept Branch Manager or Worker PINs.
 */
export function verifyStoreOwnerPin(
  pin: string,
  allUsers: User[] = [],
  masterPin?: string
): { valid: boolean; authorizedBy?: User } {
  const cleanPin = (pin || '').trim();
  if (!cleanPin) return { valid: false };

  const ownerUsers = allUsers.filter(
    (u) => isShopOwnerRole(u) && u.status !== 'inactive'
  );
  const cleanMaster = (masterPin || '').trim();

  if (cleanMaster && cleanPin === cleanMaster) {
    return {
      valid: true,
      authorizedBy: ownerUsers[0],
    };
  }

  const matchedUser = ownerUsers.find((u) => {
    const userPin = (u.pin || '').trim();
    if (!userPin || userPin !== cleanPin) return false;
    // Never let a stale or default '1234' on a protected owner shell override an active or unset Store Master PIN
    if (isProtectedOwnerAccount(u) && userPin === '1234' && cleanMaster !== '1234') {
      return false;
    }
    return true;
  });
  if (matchedUser) {
    return { valid: true, authorizedBy: matchedUser };
  }

  return { valid: false };
}

/**
 * 8 Core store classifications and department bundle roles
 */
export const PRIMARY_ROLES: Role[] = [
  'Admin',
  'Manager',
  'Cashier',
  'Inventory Staff',
  'Sales Role',
  'Stock Ins Role',
  'Stock Setup Role',
  'Expenses Role',
];

/**
 * All available system roles: Includes core classifications PLUS all 21 individual granular capability roles
 */
export const ALL_ROLES: Role[] = [
  ...PRIMARY_ROLES,
  ...ALL_21_GRANULAR_ROLES.map((r) => r.role),
];

/**
 * Get all roles assigned to a user (extracts from roles array, primary role, assignedRoles, and permissions)
 * Also ensures that default store admin/owner accounts always retain Admin.
 */
export function getUserRoles(user?: User | null): Role[] {
  if (!user) return ['Cashier'];
  const list = new Set<Role>();

  // 1. Roles array (supports 1, 2, 3, up to all 21+ roles)
  if (Array.isArray(user.roles)) {
    user.roles.forEach((r) => {
      if (r && typeof r === 'string' && r.trim()) {
        list.add(r as Role);
      }
    });
  }

  // 2. Primary role (skip 'Custom' placeholder used when roles are cleared)
  if (user.role && typeof user.role === 'string' && user.role.trim() && user.role !== 'Custom') {
    list.add(user.role as Role);
  }

  // 3. Backwards-compatible assignedRoles array
  if (Array.isArray(user.assignedRoles)) {
    user.assignedRoles.forEach((r) => {
      if (r && typeof r === 'string' && r.trim() && r !== 'Custom') {
        list.add(r as Role);
      }
    });
  }

  // 4. Default owner accounts always retain Admin
  if (isProtectedOwnerAccount(user)) {
    list.add('Admin');
  }

  const result = Array.from(list);
  if (result.length > 0) return result;
  if (user.role === 'Custom' && Array.isArray(user.roles) && user.roles.length === 0) {
    return [];
  }
  return [user.role || 'Cashier'];
}

/**
 * Check if a user or role has a specific role assigned.
 * (e.g. hasRole(user, 'Inventory Staff'), hasRole(user, 'Admin'), hasRole(user, 'Sales Role'))
 * Supports role synonyms, bundle checking, granular 21 role checking, and case insensitivity.
 */
export function hasRole(userOrRole?: User | Role | null, roleToCheck?: Role | string): boolean {
  if (!userOrRole || !roleToCheck) return false;

  const targetStr = roleToCheck.toString().trim().toLowerCase();

  // If passed a role string directly
  if (typeof userOrRole === 'string') {
    const directStr = userOrRole.trim().toLowerCase();
    if (directStr === targetStr) return true;
    if (directStr === 'admin' || directStr === 'owner') return true; // Admin/Owner has all roles
    return false;
  }

  const user = userOrRole;

  // Store owner or Admin account always has all roles
  if (isShopOwnerRole(user)) {
    return true;
  }

  const userRoles = getUserRoles(user);
  const normalizedUserRoles = userRoles.map((r) => r?.toString().trim().toLowerCase());

  // 1. Direct match in assigned roles
  if (normalizedUserRoles.includes(targetStr)) {
    return true;
  }

  // 2. Primary role match
  if (user.role && user.role.toString().trim().toLowerCase() === targetStr) {
    return true;
  }

  // 3. Composite or bundle role checks:
  // 'Inventory Staff' can be held directly OR granted by 'Stock Ins Role' / 'Stock Setup Role' / inventory permissions
  if (targetStr === 'inventory staff' || targetStr === 'inventory' || targetStr === 'storekeeper') {
    if (normalizedUserRoles.some((r) => r.includes('inventory staff') || r.includes('storekeeper'))) return true;
    if (normalizedUserRoles.some((r) => r.includes('stock ins') || r.includes('stock setup'))) return true;
    const perms = getWorkerPermissions(user);
    if (perms.canAddStockIn || perms.canAddNewProducts || perms.canCountUpdateStockBalance) return true;
  }

  if (targetStr === 'cashier' || targetStr === 'sales role' || targetStr === 'sales') {
    if (normalizedUserRoles.some((r) => r.includes('cashier') || r.includes('sales'))) return true;
    const perms = getWorkerPermissions(user);
    if (perms.canMakeSales) return true;
  }

  if (targetStr === 'expenses role' || targetStr === 'expenses') {
    if (normalizedUserRoles.some((r) => r.includes('expenses'))) return true;
    const perms = getWorkerPermissions(user);
    if (perms.canAddExpenses) return true;
  }

  if (targetStr === 'stock ins role' || targetStr === 'stock ins') {
    if (normalizedUserRoles.some((r) => r.includes('stock ins'))) return true;
    const perms = getWorkerPermissions(user);
    if (perms.canAddStockIn || perms.canManageSupplierOrders) return true;
  }

  if (targetStr === 'stock setup role' || targetStr === 'stock setup') {
    if (normalizedUserRoles.some((r) => r.includes('stock setup'))) return true;
    const perms = getWorkerPermissions(user);
    if (perms.canAddNewProducts || perms.canCreateOffers || perms.canCountUpdateStockBalance) return true;
  }

  if (targetStr === 'manager') {
    if (normalizedUserRoles.some((r) => r.includes('manager'))) return true;
  }

  // 4. Check if checking for any of the 21 granular roles by permission key or label
  const matchingGranular = ALL_21_GRANULAR_ROLES.find(
    (g) =>
      g.key.toLowerCase() === targetStr ||
      g.role.toLowerCase() === targetStr ||
      g.label.toLowerCase() === targetStr
  );
  if (matchingGranular) {
    const perms = getWorkerPermissions(user);
    if (perms[matchingGranular.key]) return true;
  }

  return false;
}

/**
 * Empty baseline permissions
 */
export const DEFAULT_EMPTY_PERMISSIONS: WorkerPermissions = {
  canMakeSales: false,
  canManageCustomerOrders: false,
  canUpdateSalesOrderStatus: false,
  canViewTotalSalesAmount: false,
  canViewManageCustomers: false,
  canReprintReceipt: false,
  canEnableSalesCommission: false,
  canAddStockIn: false,
  canManageSupplierOrders: false,
  canViewManageSupplies: false,
  canAddBadStock: false,
  canAddNewProducts: false,
  canCreateOffers: false,
  canViewStockBalance: false,
  canViewOutOfStock: false,
  canCountUpdateStockBalance: false,
  canAddExpenses: false,
  canGiveDiscounts: false,
  canGiveUnlimitedDiscounts: false,
  canEditDailyEntries: false,
  canDeleteDailyEntries: false,
  canBackdateEntries: false,
  canReturnStocks: false,
  canGenerateBarcode: false,
  canPreviewReceipt: false,
  canViewOwnSales: true,
  canViewAllSales: false,
  canViewFinancialReports: false,
  canViewBuyingPricesAndProfit: false,
  canManageExpenses: false,
};

/**
 * Combine permissions granted by multiple roles (union of allowed privileges across all assigned roles)
 */
export function getCombinedPermissionsForRoles(roles: Role[]): WorkerPermissions {
  if (roles.some((r) => {
    const norm = r?.toString().trim().toLowerCase();
    return norm === 'admin' || norm === 'owner';
  })) {
    return { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] };
  }
  const combined: WorkerPermissions = { ...DEFAULT_EMPTY_PERMISSIONS };

  roles.forEach((r) => {
    // 1. Check if it's one of the bundle roles (case-insensitive fallback)
    const rNorm = r?.toString().trim().toLowerCase();
    const roleDef =
      DEFAULT_ROLE_WORKER_PERMISSIONS[r as Role] ||
      Object.entries(DEFAULT_ROLE_WORKER_PERMISSIONS).find(
        ([k]) => k.toLowerCase() === rNorm
      )?.[1];
    if (roleDef) {
      for (const [key, val] of Object.entries(roleDef)) {
        if (val) {
          (combined as any)[key] = true;
        }
      }
    }
    // 2. Check if it matches any of the 21 granular roles (including snake_case / dot-path aliases)
    const rCompact = rNorm.replace(/[^a-z0-9]/g, '');
    const granular = ALL_21_GRANULAR_ROLES.find(
      (g) =>
        g.role.toLowerCase() === rNorm ||
        g.key.toLowerCase() === rNorm ||
        g.label.toLowerCase() === rNorm ||
        g.role.toLowerCase().replace(/[^a-z0-9]/g, '') === rCompact ||
        g.key.toLowerCase().replace(/[^a-z0-9]/g, '') === rCompact
    );
    if (granular) {
      combined[granular.key] = true;
    }
    if (
      rNorm === 'view_total_sales_amount' ||
      rNorm === 'sales.viewtotalsalesamount' ||
      rNorm === 'viewtotalsalesamount' ||
      rCompact === 'viewtotalsalesamount' ||
      rCompact === 'salesviewtotalsalesamount'
    ) {
      combined.canViewTotalSalesAmount = true;
    }
  });

  return combined;
}

/**
 * Assign all roles and granular permissions to a worker
 */
export function assignAll21RolesToWorker(worker: User): User {
  const all21RoleNames = ALL_21_GRANULAR_ROLES.map((r) => r.role);
  const nextRoles = Array.from(new Set([...getUserRoles(worker), ...all21RoleNames]));
  return setWorkerRoles(worker, nextRoles);
}

/**
 * Get effective worker permissions, combining all assigned role defaults with user-specific custom overrides
 */
export function getWorkerPermissions(user?: User | null): WorkerPermissions {
  if (!user) {
    return { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Cashier'] };
  }
  if (hasRole(user, 'Admin')) {
    return { ...DEFAULT_ROLE_WORKER_PERMISSIONS['Admin'] };
  }
  const userRoles = getUserRoles(user);
  const baseDefaults = getCombinedPermissionsForRoles(userRoles);
  const rawUser = user as any;
  const rawPerms = rawUser.permissions;

  const resolved: WorkerPermissions = { ...baseDefaults };

  if (Array.isArray(rawPerms)) {
    const arrayPerms = getCombinedPermissionsForRoles(
      rawPerms.filter((p): p is string => typeof p === 'string' && p.trim().length > 0) as Role[]
    );
    (Object.keys(arrayPerms) as (keyof WorkerPermissions)[]).forEach((k) => {
      if (arrayPerms[k]) resolved[k] = true;
    });
  } else if (rawPerms && typeof rawPerms === 'object') {
    (Object.keys(DEFAULT_EMPTY_PERMISSIONS) as (keyof WorkerPermissions)[]).forEach((k) => {
      if (typeof rawPerms[k] === 'boolean') {
        resolved[k] = rawPerms[k];
      }
    });
    if (typeof rawPerms.view_total_sales_amount === 'boolean') {
      resolved.canViewTotalSalesAmount = rawPerms.view_total_sales_amount;
    }
    if (typeof rawPerms['View total sales amount'] === 'boolean') {
      resolved.canViewTotalSalesAmount = rawPerms['View total sales amount'];
    }
    if (typeof rawPerms.viewTotalSalesAmount === 'boolean') {
      resolved.canViewTotalSalesAmount = rawPerms.viewTotalSalesAmount;
    }
    if (rawPerms.sales && typeof rawPerms.sales === 'object' && typeof rawPerms.sales.viewTotalSalesAmount === 'boolean') {
      resolved.canViewTotalSalesAmount = rawPerms.sales.viewTotalSalesAmount;
    }
  }

  if (rawUser.sales && typeof rawUser.sales === 'object' && typeof rawUser.sales.viewTotalSalesAmount === 'boolean') {
    resolved.canViewTotalSalesAmount = rawUser.sales.viewTotalSalesAmount;
  }
  if (typeof rawUser.view_total_sales_amount === 'boolean') {
    resolved.canViewTotalSalesAmount = rawUser.view_total_sales_amount;
  }
  // Ensure existing workers without explicit canViewOwnSales default to TRUE
  if (!rawPerms || typeof rawPerms !== 'object' || typeof rawPerms.canViewOwnSales !== 'boolean') {
    resolved.canViewOwnSales = true;
  }

  return resolved;
}

/**
 * Resolve the normalized 8-flag split financialPermissions object for a worker.
 * Owner / Super Admin (`nivajuma@gmail.com` / `rofanipos@gmail.com`) always have all flags TRUE.
 * Seamlessly falls back to legacy `user.permissions` flags for existing Firestore worker documents.
 */
export function getWorkerFinancialPermissions(user?: User | null): WorkerFinancialPermissions {
  if (!user) return { ...DEFAULT_FINANCIAL_PERMISSIONS };
  const emailLow = String(user.email || '').trim().toLowerCase();
  if (
    isShopOwnerRole(user) ||
    isProtectedOwnerAccount(user) ||
    emailLow === 'nivajuma@gmail.com' ||
    emailLow === 'rofanipos@gmail.com'
  ) {
    return { ...ADMIN_FINANCIAL_PERMISSIONS };
  }

  const rawFp = (user as any).financialPermissions;
  const legacy = getWorkerPermissions(user);
  const rawLegacy = (user as any).permissions;

  const pickBool = (key: keyof WorkerFinancialPermissions, fallback: boolean): boolean => {
    if (rawFp && typeof rawFp === 'object' && typeof rawFp[key] === 'boolean') {
      return rawFp[key];
    }
    return fallback;
  };

  const legacyBuyingOrProfit = Boolean(rawLegacy?.canViewBuyingPricesAndProfit ?? legacy.canViewBuyingPricesAndProfit);
  const legacyReports = Boolean(rawLegacy?.canViewFinancialReports ?? legacy.canViewFinancialReports);
  const legacyExpenses = Boolean(
    typeof rawLegacy?.canManageExpenses === 'boolean'
      ? rawLegacy.canManageExpenses
      : rawLegacy?.canAddExpenses ?? (legacy.canManageExpenses || legacy.canAddExpenses)
  );
  const canAddDailyExpense = pickBool(
    'canAddDailyExpense',
    typeof rawFp?.canManageExpenses === 'boolean' ? rawFp.canManageExpenses : legacyExpenses
  );
  const canViewOwnExpenses = pickBool(
    'canViewOwnExpenses',
    typeof rawFp?.canManageExpenses === 'boolean' ? rawFp.canManageExpenses : legacyExpenses
  );
  const canViewAllExpenses = pickBool('canViewAllExpenses', false);
  const canEditOrDeleteExpenses = pickBool('canEditOrDeleteExpenses', false);
  const canManageExpensesSummary =
    canAddDailyExpense || canViewOwnExpenses || canViewAllExpenses || canEditOrDeleteExpenses;

  return {
    canViewOwnSales: pickBool(
      'canViewOwnSales',
      typeof rawLegacy?.canViewOwnSales === 'boolean' ? rawLegacy.canViewOwnSales : true
    ),
    canViewTodaySales: pickBool(
      'canViewTodaySales',
      typeof user.canViewTodaySales === 'boolean' ? user.canViewTodaySales : true
    ),
    canViewTodayShiftTotal: pickBool('canViewTodayShiftTotal', true),
    canViewAllReports: pickBool(
      'canViewAllReports',
      typeof user.canViewAllReports === 'boolean' ? user.canViewAllReports : false
    ),
    canViewPreviousSales: pickBool(
      'canViewPreviousSales',
      typeof user.canViewPreviousSales === 'boolean' ? user.canViewPreviousSales : false
    ),
    canViewAccountBalance: pickBool(
      'canViewAccountBalance',
      typeof user.canViewAccountBalance === 'boolean' ? user.canViewAccountBalance : false
    ),
    canViewTotalRevenue: pickBool(
      'canViewTotalRevenue',
      typeof user.canViewTotalRevenue === 'boolean' ? user.canViewTotalRevenue : false
    ),
    canViewDateRanges: pickBool(
      'canViewDateRanges',
      typeof user.canViewDateRanges === 'boolean' ? user.canViewDateRanges : false
    ),
    canExportReports: pickBool(
      'canExportReports',
      typeof user.canExportReports === 'boolean' ? user.canExportReports : false
    ),
    canViewCreditCustomers: pickBool(
      'canViewCreditCustomers',
      typeof user.canViewCreditCustomers === 'boolean' ? user.canViewCreditCustomers : false
    ),
    canViewAllSales: pickBool('canViewAllSales', Boolean(legacy.canViewAllSales)),
    canViewBuyingPrices: pickBool('canViewBuyingPrices', legacyBuyingOrProfit),
    canViewProfitAndMargins: pickBool('canViewProfitAndMargins', legacyBuyingOrProfit || legacyReports),
    canViewBankAndTillStatement: pickBool('canViewBankAndTillStatement', legacyReports),
    canViewWagesAndCommissions: pickBool('canViewWagesAndCommissions', legacyReports),
    canManageExpenses: canManageExpensesSummary,
    canAddDailyExpense,
    canViewOwnExpenses,
    canViewAllExpenses,
    canEditOrDeleteExpenses,
    canViewSupplierBills: pickBool(
      'canViewSupplierBills',
      typeof user.canViewSupplierBills === 'boolean' ? user.canViewSupplierBills : false
    ),
    canDeleteSupplierBills: pickBool(
      'canDeleteSupplierBills',
      typeof user.canDeleteSupplierBills === 'boolean' ? user.canDeleteSupplierBills : false
    ),
    canViewSupplierBalances: pickBool(
      'canViewSupplierBalances',
      typeof user.canViewSupplierBalances === 'boolean' ? user.canViewSupplierBalances : false
    ),
    canCreatePurchaseOrders: pickBool(
      'canCreatePurchaseOrders',
      typeof user.canCreatePurchaseOrders === 'boolean' ? user.canCreatePurchaseOrders : false
    ),
    canRecordSupplierPayments: pickBool(
      'canRecordSupplierPayments',
      typeof user.canRecordSupplierPayments === 'boolean' ? user.canRecordSupplierPayments : false
    ),
    canBulkImportProducts: pickBool(
      'canBulkImportProducts',
      typeof user.canBulkImportProducts === 'boolean' ? user.canBulkImportProducts : false
    ),
    canQuickRestock: pickBool(
      'canQuickRestock',
      typeof user.canQuickRestock === 'boolean' ? user.canQuickRestock : false
    ),
    canPerformStockCounts: pickBool(
      'canPerformStockCounts',
      typeof user.canPerformStockCounts === 'boolean' ? user.canPerformStockCounts : false
    ),
    canViewAllStockLogs: pickBool(
      'canViewAllStockLogs',
      typeof user.canViewAllStockLogs === 'boolean' ? user.canViewAllStockLogs : false
    ),
    canApplyDiscounts: pickBool(
      'canApplyDiscounts',
      typeof user.canApplyDiscounts === 'boolean' ? user.canApplyDiscounts : false
    ),
    requireReferenceForDigitalSales: pickBool(
      'requireReferenceForDigitalSales',
      typeof user.requireReferenceForDigitalSales === 'boolean'
        ? user.requireReferenceForDigitalSales
        : false
    ),
  };
}

/**
 * Keep legacy `permissions` booleans aligned whenever split `financialPermissions` change.
 */
export function syncLegacyPermissionsWithFinancial(
  perms: WorkerPermissions,
  fp: WorkerFinancialPermissions
): WorkerPermissions {
  const anyExpenseAccess = Boolean(
    fp.canAddDailyExpense ||
      fp.canViewOwnExpenses ||
      fp.canViewAllExpenses ||
      fp.canEditOrDeleteExpenses
  );
  return {
    ...perms,
    canViewOwnSales: fp.canViewOwnSales,
    canViewAllSales: fp.canViewAllSales,
    canManageExpenses: anyExpenseAccess,
    canAddExpenses: Boolean(fp.canAddDailyExpense),
    canViewBuyingPricesAndProfit: fp.canViewProfitAndMargins && fp.canViewBuyingPrices,
    canViewFinancialReports:
      fp.canViewProfitAndMargins || fp.canViewBankAndTillStatement || fp.canViewWagesAndCommissions,
  };
}

/**
 * Per-worker split Financial Permission helpers (Owner / Super Admin always retain full access).
 */
export function canViewOwnSalesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewOwnSales;
}

export function canViewTodaySalesPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewTodaySales === 'boolean') {
    return user.financialPermissions.canViewTodaySales;
  }
  if (typeof user.canViewTodaySales === 'boolean') {
    return user.canViewTodaySales;
  }
  return getWorkerFinancialPermissions(user).canViewTodaySales;
}

export function canViewTodayShiftTotalPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewTodayShiftTotal;
}

export function requiresReferenceForDigitalSalesPermission(user?: User | null): boolean {
  if (!user) return false;
  if (typeof user.financialPermissions?.requireReferenceForDigitalSales === 'boolean') {
    return user.financialPermissions.requireReferenceForDigitalSales;
  }
  if (typeof user.requireReferenceForDigitalSales === 'boolean') {
    return user.requireReferenceForDigitalSales;
  }
  return false;
}

export function canViewPreviousSalesPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewDateRanges === 'boolean') {
    return user.financialPermissions.canViewDateRanges;
  }
  if (typeof user.financialPermissions?.canViewPreviousSales === 'boolean') {
    return user.financialPermissions.canViewPreviousSales;
  }
  return Boolean(user.canViewDateRanges || user.canViewPreviousSales);
}

export function canViewAccountBalancePermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewAccountBalance === 'boolean') {
    return user.financialPermissions.canViewAccountBalance;
  }
  return Boolean(user.canViewAccountBalance);
}

export function canViewTotalRevenuePermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewTotalRevenue === 'boolean') {
    return user.financialPermissions.canViewTotalRevenue;
  }
  return Boolean(user.canViewTotalRevenue);
}

export function canViewDateRangesPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewDateRanges === 'boolean') {
    return user.financialPermissions.canViewDateRanges;
  }
  if (typeof user.financialPermissions?.canViewPreviousSales === 'boolean') {
    return user.financialPermissions.canViewPreviousSales;
  }
  return Boolean(user.canViewDateRanges || user.canViewPreviousSales);
}

export function canViewAllReportsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewAllReports === 'boolean') {
    return user.financialPermissions.canViewAllReports;
  }
  return Boolean(user.canViewAllReports);
}

export function canExportReportsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canExportReports === 'boolean') {
    return user.financialPermissions.canExportReports;
  }
  return Boolean(user.canExportReports);
}

export function canViewCreditCustomersPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewCreditCustomers === 'boolean') {
    return user.financialPermissions.canViewCreditCustomers;
  }
  return Boolean(user.canViewCreditCustomers);
}

export function canViewSupplierBillsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewSupplierBills === 'boolean') {
    return user.financialPermissions.canViewSupplierBills;
  }
  return Boolean(user.canViewSupplierBills);
}

export function canDeleteSupplierBillsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canDeleteSupplierBills === 'boolean') {
    return user.financialPermissions.canDeleteSupplierBills;
  }
  return Boolean(user.canDeleteSupplierBills);
}

export function canViewSupplierBalancesPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewSupplierBalances === 'boolean') {
    return user.financialPermissions.canViewSupplierBalances;
  }
  return Boolean(user.canViewSupplierBalances);
}

export function canCreatePurchaseOrdersPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canCreatePurchaseOrders === 'boolean') {
    return user.financialPermissions.canCreatePurchaseOrders;
  }
  return Boolean(user.canCreatePurchaseOrders);
}

export function canRecordSupplierPaymentsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canRecordSupplierPayments === 'boolean') {
    return user.financialPermissions.canRecordSupplierPayments;
  }
  return Boolean(user.canRecordSupplierPayments);
}

export function canBulkImportProductsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canBulkImportProducts === 'boolean') {
    return user.financialPermissions.canBulkImportProducts;
  }
  return Boolean(user.canBulkImportProducts);
}

export function canQuickRestockPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canQuickRestock === 'boolean') {
    return user.financialPermissions.canQuickRestock;
  }
  return Boolean(user.canQuickRestock);
}

export function canPerformStockCountsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canPerformStockCounts === 'boolean') {
    return user.financialPermissions.canPerformStockCounts;
  }
  return Boolean(user.canPerformStockCounts);
}

export function canViewAllStockLogsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canViewAllStockLogs === 'boolean') {
    return user.financialPermissions.canViewAllStockLogs;
  }
  return Boolean(user.canViewAllStockLogs);
}

export function canApplyDiscountsPermission(user?: User | null): boolean {
  if (!user) return false;
  if (isShopOwnerRole(user)) return true;
  if (typeof user.financialPermissions?.canApplyDiscounts === 'boolean') {
    return user.financialPermissions.canApplyDiscounts;
  }
  return Boolean(user.canApplyDiscounts);
}

export function canViewAllSalesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewAllSales;
}

export function canManageExpensesPermission(user?: User | null): boolean {
  if (!user) return false;
  const fp = getWorkerFinancialPermissions(user);
  return Boolean(
    fp.canAddDailyExpense ||
      fp.canViewOwnExpenses ||
      fp.canViewAllExpenses ||
      fp.canEditOrDeleteExpenses ||
      fp.canManageExpenses
  );
}

export function canAddDailyExpensePermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canAddDailyExpense;
}

export function canViewOwnExpensesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewOwnExpenses;
}

export function canViewAllExpensesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewAllExpenses;
}

export function canEditOrDeleteExpensesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canEditOrDeleteExpenses;
}

/**
 * Check whether an expense entry was recorded by the given worker.
 */
export function isExpenseRecordedByUser(
  expense: {
    recordedBy?: string;
    recordedById?: string;
    recordedByEmail?: string;
  } | null | undefined,
  user: User | null | undefined
): boolean {
  if (!expense || !user) return false;
  const norm = (v?: string | null) => String(v || '').trim().toLowerCase();
  const uid = norm(user.id);
  const name = norm(user.name);
  const username = norm(user.username);
  const email = norm(user.email);

  const recId = norm(expense.recordedById);
  const recEmail = norm(expense.recordedByEmail);
  const recBy = norm(expense.recordedBy);

  if (uid && recId && recId === uid) return true;
  if (email && recEmail && recEmail === email) return true;
  if (recBy) {
    if (name && recBy === name) return true;
    if (username && recBy === username) return true;
    if (email && recBy === email) return true;
    if (uid && recBy === uid) return true;
  }
  return false;
}

export function canViewBuyingPricesPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewBuyingPrices;
}

export function canViewProfitAndMarginsPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewProfitAndMargins;
}

export function canViewBankAndTillStatementPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewBankAndTillStatement;
}

export function canViewWagesAndCommissionsPermission(user?: User | null): boolean {
  if (!user) return false;
  return getWorkerFinancialPermissions(user).canViewWagesAndCommissions;
}

export function canViewFinancialReportsPermission(user?: User | null): boolean {
  if (!user) return false;
  const fp = getWorkerFinancialPermissions(user);
  return (
    fp.canViewProfitAndMargins ||
    fp.canViewBankAndTillStatement ||
    fp.canViewWagesAndCommissions
  );
}

export function canViewBuyingPricesAndProfitPermission(user?: User | null): boolean {
  if (!user) return false;
  const fp = getWorkerFinancialPermissions(user);
  return fp.canViewBuyingPrices || fp.canViewProfitAndMargins;
}

export function canUserAccessTab(
  user: User | null | undefined,
  tab: TabKey | string,
  isOwnerSession: boolean = false
): boolean {
  if (tab === 'about' || tab === 'menu') return true;
  if (!user) return false;
  if (isOwnerSession || isShopOwnerRole(user)) return true;
  if (tab === 'mysales') {
    return (
      canViewOwnSalesPermission(user) ||
      canViewTodaySalesPermission(user) ||
      canViewTodayShiftTotalPermission(user) ||
      canViewAllSalesPermission(user)
    );
  }
  if (tab === 'reports') {
    return (
      canViewFinancialReportsPermission(user) ||
      canViewAllSalesPermission(user) ||
      canViewTodaySalesPermission(user)
    );
  }
  if (tab === 'expenses') {
    return canManageExpensesPermission(user);
  }
  if (tab === 'cashmanagement' || tab === 'cashinhand' || tab === 'bankaccounts') {
    return canViewBankAndTillStatementPermission(user);
  }
  return hasTabPermission(user, tab as TabKey);
}

/**
 * Check whether a transaction/receipt was sold by the given worker.
 * Matches soldBy, staffId, cashierId, workerId, salesRepId against user.id,
 * OR soldBy/staffName/cashierName/workerName/salesRepName against user name/username/email.
 */
export function isSaleMadeByUser(
  tx: {
    soldBy?: string;
    soldById?: string;
    staffId?: string;
    staffName?: string;
    cashierId?: string;
    cashierName?: string;
    workerId?: string;
    workerName?: string;
    salesRepId?: string;
    salesRepName?: string;
  } | null | undefined,
  user: User | null | undefined,
  fallbackEmail?: string | null
): boolean {
  if (!tx || !user) return false;
  const norm = (v?: string | null) => String(v || '').trim().toLowerCase();
  const uid = norm(user.id);
  const name = norm(user.name);
  const username = norm(user.username);
  const email = norm(user.email);
  const fbEmail = norm(fallbackEmail);

  const idCandidates = [tx.soldById, tx.soldBy, tx.staffId, tx.cashierId, tx.workerId, tx.salesRepId].map(norm).filter(Boolean);
  if (uid && idCandidates.includes(uid)) return true;
  if (email && idCandidates.includes(email)) return true;
  if (fbEmail && idCandidates.includes(fbEmail)) return true;

  const nameCandidates = [tx.soldBy, tx.staffName, tx.cashierName, tx.workerName, tx.salesRepName].map(norm).filter(Boolean);
  if (name && nameCandidates.includes(name)) return true;
  if (username && nameCandidates.includes(username)) return true;
  if (email && nameCandidates.includes(email)) return true;
  if (fbEmail && nameCandidates.includes(fbEmail)) return true;

  return false;
}

/**
 * Single source of truth for scoping transactions to a signed-in session.
 * Independently enforces `viewAllStoreSales` and `canViewDateRanges` whenever
 * the user is not Owner/Admin and Owner PIN is not unlocked.
 */
export function scopeTransactionsForSession<
  T extends {
    soldBy?: string;
    soldById?: string;
    staffId?: string;
    staffName?: string;
    cashierId?: string;
    cashierName?: string;
    workerId?: string;
    workerName?: string;
    salesRepId?: string;
    salesRepName?: string;
  }
>(
  transactions: T[],
  options: {
    user?: User | null;
    isOwnerOrAdmin?: boolean;
    ownerPinUnlocked?: boolean;
    viewAllStoreSales?: boolean;
    canViewDateRanges?: boolean;
    todayDateKey: string;
    getDateKey: (tx: T) => string;
  }
): T[] {
  const {
    user,
    isOwnerOrAdmin = false,
    ownerPinUnlocked = false,
    viewAllStoreSales,
    canViewDateRanges,
    todayDateKey,
    getDateKey,
  } = options;
  if (isOwnerOrAdmin || ownerPinUnlocked) {
    return transactions;
  }
  const allowAllSales =
    typeof viewAllStoreSales === 'boolean'
      ? viewAllStoreSales
      : Boolean(user && canViewAllSalesPermission(user));
  const allowDateRanges =
    typeof canViewDateRanges === 'boolean'
      ? canViewDateRanges
      : Boolean(user && canViewDateRangesPermission(user));

  let scoped = transactions;
  if (!allowAllSales) {
    scoped = scoped.filter((tx) => isSaleMadeByUser(tx, user));
  }
  if (!allowDateRanges) {
    scoped = scoped.filter((tx) => getDateKey(tx) === todayDateKey);
  }
  return scoped;
}

/**
 * Check if a specific worker has a given granular capability
 */
export function hasWorkerPermission(
  user: User | null | undefined,
  permissionKey: keyof WorkerPermissions
): boolean {
  if (!user) return false;
  if (hasRole(user, 'Admin')) return true; // Admins always have master access
  const permissions = getWorkerPermissions(user);
  return !!permissions[permissionKey];
}

/**
 * Check if a role or user has access to a specific tab
 * Enhanced: checks both role baseline and custom worker permissions!
 */
export function hasTabPermission(roleOrUser: Role | User, tab: TabKey): boolean {
  if (tab === 'about' || tab === 'menu') return true;
  if (typeof roleOrUser === 'string') {
    const norm = roleOrUser.toString().trim().toLowerCase();
    if (isOwnerOnlyFinancialTab(tab)) {
      return norm === 'admin' || norm === 'owner';
    }
    const config = ROLE_CONFIGURATIONS[roleOrUser];
    if (!config) return false;
    return config.allowedTabs.includes(tab);
  }

  const user = roleOrUser;
  if (tab === 'mysales') {
    return canViewOwnSalesPermission(user) || canViewAllSalesPermission(user);
  }
  if (tab === 'reports') {
    return isShopOwnerRole(user) || canViewFinancialReportsPermission(user) || canViewAllSalesPermission(user);
  }
  if (tab === 'expenses') {
    return isShopOwnerRole(user) || canManageExpensesPermission(user);
  }
  if (tab === 'cashmanagement' || tab === 'cashinhand' || tab === 'bankaccounts') {
    return isShopOwnerRole(user) || canViewFinancialReportsPermission(user);
  }
  if (isOwnerOnlyFinancialTab(tab)) {
    return isShopOwnerRole(user);
  }
  if (hasRole(user, 'Admin') || isShopOwnerRole(user)) return true;

  // Check all assigned roles (case-insensitive lookup against ROLE_CONFIGURATIONS)
  const roles = getUserRoles(user);
  for (const r of roles) {
    const directConfig = ROLE_CONFIGURATIONS[r];
    const matchedConfig =
      directConfig ||
      Object.entries(ROLE_CONFIGURATIONS).find(
        ([k]) => k.toLowerCase() === r.toString().trim().toLowerCase()
      )?.[1];
    if (matchedConfig && matchedConfig.allowedTabs.includes(tab)) {
      return true;
    }
  }

  // Dynamic permission expansion based on flexible worker roles
  const perms = getWorkerPermissions(user);
  switch (tab) {
    case 'pos':
      return perms.canMakeSales;
    case 'inventory':
      return perms.canAddStockIn || perms.canAddNewProducts || perms.canAddBadStock || perms.canViewOutOfStock || perms.canCountUpdateStockBalance;
    case 'purchasing':
      return perms.canAddStockIn || perms.canManageSupplierOrders || perms.canViewManageSupplies;
    case 'stocktake':
      return perms.canCountUpdateStockBalance;
    case 'contacts':
      return perms.canViewManageCustomers || perms.canViewManageSupplies || perms.canManageSupplierOrders;
    case 'onlineorders':
      return perms.canManageCustomerOrders || perms.canUpdateSalesOrderStatus;
    case 'attendance':
      return perms.canEnableSalesCommission;
    case 'auditlogs':
      return isShopOwnerRole(user);
    case 'settings':
      return isShopOwnerRole(user) || canManageSettings(user);
    default:
      return false;
  }
}

/**
 * Check if a role or user can manage workers (add/edit/delete)
 */
export function canManageStaff(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin') || hasRole(roleOrUser, 'Manager')) return true;
    return getUserRoles(roleOrUser).some((r) => ROLE_CONFIGURATIONS[r]?.canManageStaff);
  }
  return ROLE_CONFIGURATIONS[roleOrUser]?.canManageStaff ?? false;
}

/**
 * Check if a role or user can view all worker PINs in clear text
 */
export function canViewStaffPins(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin')) return true;
    return getUserRoles(roleOrUser).some((r) => ROLE_CONFIGURATIONS[r]?.canViewStaffPins);
  }
  return ROLE_CONFIGURATIONS[roleOrUser]?.canViewStaffPins ?? false;
}

/**
 * Check if a role or user can view gross profit margins and business profit numbers
 */
export function canViewGrossProfit(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    return isShopOwnerRole(roleOrUser) || canViewProfitAndMarginsPermission(roleOrUser);
  }
  const norm = roleOrUser.toString().trim().toLowerCase();
  return norm === 'admin' || norm === 'owner';
}

/**
 * Check if a role or user can view or modify system/data/tax settings
 */
export function canManageSettings(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin')) return true;
    return getUserRoles(roleOrUser).some((r) => ROLE_CONFIGURATIONS[r]?.canManageSettings);
  }
  return ROLE_CONFIGURATIONS[roleOrUser]?.canManageSettings ?? false;
}

/**
 * Check if a role or user can delete inventory items
 */
export function canDeleteInventory(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin')) return true;
    return (
      hasWorkerPermission(roleOrUser, 'canDeleteDailyEntries') ||
      getUserRoles(roleOrUser).some((r) => ROLE_CONFIGURATIONS[r]?.canDeleteInventory) ||
      false
    );
  }
  return ROLE_CONFIGURATIONS[roleOrUser]?.canDeleteInventory ?? false;
}

/**
 * Check if a role or user can edit or create inventory products
 */
export function canEditInventory(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin')) return true;
    return (
      hasWorkerPermission(roleOrUser, 'canAddNewProducts') ||
      hasWorkerPermission(roleOrUser, 'canAddStockIn') ||
      hasRole(roleOrUser, 'Manager') ||
      hasRole(roleOrUser, 'Inventory Staff')
    );
  }
  return roleOrUser === 'Admin' || roleOrUser === 'Manager' || roleOrUser === 'Inventory Staff';
}

/**
 * Check if a role or user can edit or view product cost/buying prices
 */
export function canEditCostPrices(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    return isShopOwnerRole(roleOrUser) || canViewBuyingPricesPermission(roleOrUser);
  }
  const norm = roleOrUser.toString().trim().toLowerCase();
  return norm === 'admin' || norm === 'owner';
}

/**
 * Check if a role or user can authorize custom sales discounts
 */
export function canAuthorizeDiscounts(roleOrUser: Role | User): boolean {
  if (typeof roleOrUser === 'object') {
    if (hasRole(roleOrUser, 'Admin')) return true;
    return (
      hasWorkerPermission(roleOrUser, 'canGiveDiscounts') ||
      getUserRoles(roleOrUser).some((r) => ROLE_CONFIGURATIONS[r]?.canAuthorizeDiscounts) ||
      false
    );
  }
  return ROLE_CONFIGURATIONS[roleOrUser]?.canAuthorizeDiscounts ?? false;
}

/**
 * Strict data/action-level RBAC checks (aligned with Firestore security rules).
 * Passing isOwnerSession=false guarantees invited/PIN workers can never escalate.
 */
export function canDeleteTransactions(
  user: User | null | undefined,
  isOwnerSession: boolean
): boolean {
  return Boolean(isOwnerSession && user && isShopOwnerRole(user));
}

export function canArchiveToRecycleBin(
  user: User | null | undefined,
  isOwnerSession: boolean
): boolean {
  return Boolean(isOwnerSession && user && isShopOwnerRole(user));
}

export function canManageExpenses(
  user: User | null | undefined,
  isOwnerSession: boolean
): boolean {
  if (!user) return false;
  const emailLow = String(user.email || '').trim().toLowerCase();
  if (
    (isOwnerSession && isShopOwnerRole(user)) ||
    emailLow === 'nivajuma@gmail.com' ||
    emailLow === 'rofanipos@gmail.com'
  ) {
    return true;
  }
  return canAddDailyExpensePermission(user);
}

export function canDeleteExpenses(
  user: User | null | undefined,
  isOwnerSession: boolean
): boolean {
  if (!user) return false;
  const emailLow = String(user.email || '').trim().toLowerCase();
  if (
    (isOwnerSession && isShopOwnerRole(user)) ||
    emailLow === 'nivajuma@gmail.com' ||
    emailLow === 'rofanipos@gmail.com'
  ) {
    return true;
  }
  return canEditOrDeleteExpensesPermission(user);
}

export function canRestock(
  user: User | null | undefined,
  isOwnerSession: boolean
): boolean {
  if (!user) return false;
  if (isOwnerSession && isShopOwnerRole(user)) return true;
  return (
    hasWorkerPermission(user, 'canAddStockIn') ||
    hasRole(user, 'Manager') ||
    hasRole(user, 'Inventory Staff') ||
    hasRole(user, 'Storekeeper') ||
    hasRole(user, 'Stock Ins Role')
  );
}

export function canUpdateCatalogPrice(
  user: User | null | undefined,
  isOwnerSession: boolean,
  isCostPriceChange: boolean = false
): boolean {
  if (!user) return false;
  if (isOwnerSession && isShopOwnerRole(user)) return true;
  if (isCostPriceChange) return false;
  return hasWorkerPermission(user, 'canEditDailyEntries');
}

export const OWNER_ONLY_SYNC_TYPES = new Set<string>([
  'recycle_bin',
  'bank_account',
  'financial_year',
  'store_profile',
  'store_settings',
  'expense_categories',
  'user',
]);

export function isOwnerOnlyPendingSyncItem(item: {
  type?: string;
  data?: any;
}): boolean {
  const t = String(item?.type || '');
  if (OWNER_ONLY_SYNC_TYPES.has(t)) return true;
  if (item?.data?._deleted === true) return true;
  return false;
}

/**
 * Get role styling badges
 */
export function getRoleBadgeStyle(role: Role): {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  pillColor: string;
} {
  switch (role) {
    case 'Admin':
    case 'Owner':
      return {
        badgeBg: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
        badgeText: 'text-rose-400',
        badgeBorder: 'border-rose-500/30',
        pillColor: 'bg-rose-500 text-white',
      };
    case 'Manager':
    case 'Branch Manager':
      return {
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        badgeText: 'text-amber-400',
        badgeBorder: 'border-amber-500/30',
        pillColor: 'bg-amber-500 text-white',
      };
    case 'Cashier':
    case 'Staff':
    case 'Attendant':
      return {
        badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        badgeText: 'text-emerald-400',
        badgeBorder: 'border-emerald-500/30',
        pillColor: 'bg-emerald-500 text-white',
      };
    case 'Inventory Staff':
    case 'Storekeeper':
      return {
        badgeBg: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
        badgeText: 'text-sky-400',
        badgeBorder: 'border-sky-500/30',
        pillColor: 'bg-sky-500 text-white',
      };
    case 'Sales Role':
      return {
        badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        badgeText: 'text-emerald-400',
        badgeBorder: 'border-emerald-500/30',
        pillColor: 'bg-emerald-500 text-white',
      };
    case 'Stock Ins Role':
      return {
        badgeBg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
        badgeText: 'text-cyan-400',
        badgeBorder: 'border-cyan-500/30',
        pillColor: 'bg-cyan-500 text-white',
      };
    case 'Stock Setup Role':
      return {
        badgeBg: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
        badgeText: 'text-indigo-400',
        badgeBorder: 'border-indigo-500/30',
        pillColor: 'bg-indigo-500 text-white',
      };
    case 'Expenses Role':
      return {
        badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        badgeText: 'text-amber-400',
        badgeBorder: 'border-amber-500/30',
        pillColor: 'bg-amber-500 text-white',
      };
    default:
      return {
        badgeBg: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
        badgeText: 'text-slate-400',
        badgeBorder: 'border-slate-500/30',
        pillColor: 'bg-slate-500 text-white',
      };
  }
}

export interface SelectableRoleOption {
  role: Role;
  label: string;
  badge: string;
  category: 'sales' | 'stock' | 'finance' | 'primary' | 'admin';
  description: string;
  permissionsSummary: string;
}

export const ALL_SELECTABLE_ROLES: SelectableRoleOption[] = [
  {
    role: 'Sales Role',
    label: 'Sales Role (POS & Customer Orders)',
    badge: 'Sales Role',
    category: 'sales',
    description: 'Specialized role for counter sales, customer orders, order fulfillment, and commission tracking.',
    permissionsSummary: 'Sales, Customer Orders, Status, Customers, Commissions, Receipts',
  },
  {
    role: 'Stock Ins Role',
    label: 'Stock Ins Role (Receiving & Supplies)',
    badge: 'Stock Ins',
    category: 'stock',
    description: 'Responsible for receiving warehouse arrivals, managing supplier purchase orders, and logging bad stock.',
    permissionsSummary: 'Stock In, Supplier Orders, Supply Management, Bad/Damaged Stock',
  },
  {
    role: 'Stock Setup Role',
    label: 'Stock Setup Role (Catalog & QR Codes)',
    badge: 'Stock Setup',
    category: 'stock',
    description: 'Responsible for adding new items, discount promotions, viewing out-of-stock items, physical counts, and QR codes.',
    permissionsSummary: 'Add Products, Offers, Out-of-Stock View, Stock Balance, QR Codes',
  },
  {
    role: 'Expenses Role',
    label: 'Expenses Role (Expenditures & Petty Cash)',
    badge: 'Expenses Role',
    category: 'finance',
    description: 'Dedicated to recording store operational expenses, petty cash, and daily business payments.',
    permissionsSummary: 'Log Expenses, Edit Daily Entries, Cash Management',
  },
  {
    role: 'Cashier',
    label: 'Cashier (Standard POS & Cash Drawer)',
    badge: 'Cashier',
    category: 'primary',
    description: 'Standard retail sales cashier for daily checkout, scanning, payment processing, and customer receipts.',
    permissionsSummary: 'Make Sales, Customer Orders, View Customers, Receipt Preview',
  },
  {
    role: 'Inventory Staff',
    label: 'Inventory Staff (Storekeeper & Restocking)',
    badge: 'Storekeeper',
    category: 'primary',
    description: 'Warehouse storekeeper managing arrivals, physical counts, supplier goods, and catalog updates.',
    permissionsSummary: 'Stock In, Supplier Orders, Supplies, Bad Stock, Add Products, Counts, QR Codes',
  },
  {
    role: 'Manager',
    label: 'Branch Manager (Operations Oversight)',
    badge: 'Manager',
    category: 'primary',
    description: 'Operational manager with authorization to grant sales discounts, oversee inventory, and inspect financial metrics.',
    permissionsSummary: 'All Sales + All Stock + Expenses + Discounts + Staff Attendance',
  },
  {
    role: 'Admin',
    label: 'Administrator (Owner / Root Access)',
    badge: 'Admin',
    category: 'admin',
    description: 'Unrestricted full master access to all system tabs, financial data, worker PINs, and store configurations.',
    permissionsSummary: 'Unrestricted Full Master Access Across Everything',
  },
];

/**
 * Assign an exact set of multiple roles to a worker (supports 1, 2, 3, 4, 5+ roles!)
 * Automatically recalculates and applies combined permissions across all assigned roles.
 */
export function setWorkerRoles(worker: User, newRoles: Role[]): User {
  let safeRoles: Role[] = newRoles.length > 0 ? Array.from(new Set(newRoles)) : ['Cashier'];

  // Protect store owner from losing Admin
  if (isProtectedOwnerAccount(worker) && !safeRoles.includes('Admin')) {
    safeRoles.push('Admin');
  }

  // Primary display role priority: Admin > Owner > Manager > first role
  const primaryRole: Role = safeRoles.includes('Admin')
    ? 'Admin'
    : safeRoles.includes('Owner')
    ? 'Owner'
    : safeRoles.includes('Manager')
    ? 'Manager'
    : safeRoles[0];

  const combinedPerms = getCombinedPermissionsForRoles(safeRoles);

  return {
    ...worker,
    role: primaryRole,
    roles: safeRoles,
    assignedRoles: safeRoles,
    permissions: {
      ...combinedPerms,
      ...(worker.permissions || {}),
    },
    customRoleTitle:
      worker.customRoleTitle ||
      (safeRoles.length > 1 ? `${safeRoles.length} Roles Assigned` : safeRoles[0]),
  };
}

/**
 * Add an additional role to a worker without deleting their existing roles.
 * Supports adding more than 3 roles!
 */
export function addRoleToWorker(worker: User, roleToAdd: Role): User {
  const currentRoles = getUserRoles(worker);
  if (currentRoles.includes(roleToAdd)) {
    return worker;
  }
  return setWorkerRoles(worker, [...currentRoles, roleToAdd]);
}

/**
 * Remove a specific role from a worker.
 */
export function removeRoleFromWorker(worker: User, roleToRemove: Role): User {
  const currentRoles = getUserRoles(worker);
  if (roleToRemove === 'Admin' && isProtectedOwnerAccount(worker)) {
    return worker;
  }
  const updatedRoles = currentRoles.filter((r) => r !== roleToRemove);
  return setWorkerRoles(worker, updatedRoles.length > 0 ? updatedRoles : ['Cashier']);
}

/**
 * Toggle a role on/off for a worker
 */
export function toggleRoleOnWorker(worker: User, roleToToggle: Role): User {
  const currentRoles = getUserRoles(worker);
  if (currentRoles.includes(roleToToggle)) {
    return removeRoleFromWorker(worker, roleToToggle);
  } else {
    return addRoleToWorker(worker, roleToToggle);
  }
}

/**
 * Apply a role package to any worker, updating both their role and default permissions.
 * Safeguard: If the worker had Admin, preserves Admin in their roles array!
 */
export function applyRoleToWorker(worker: User, newRole: Role, append: boolean = false): User {
  if (append) {
    return addRoleToWorker(worker, newRole);
  }
  const currentRoles = getUserRoles(worker);
  let updatedRoles: Role[];
  if (currentRoles.includes('Admin')) {
    // Keep Admin so the administrator is NEVER locked out!
    updatedRoles = Array.from(new Set([...currentRoles, newRole]));
  } else {
    updatedRoles = [newRole];
  }
  return setWorkerRoles(worker, updatedRoles);
}

/**
 * Toggle an entire role bundle (Sales, Stock Ins, Stock Setup, Expenses, Other) for any worker
 */
export function toggleRoleCategoryOnWorker(
  worker: User,
  category: 'sales' | 'stockIns' | 'stockSetup' | 'expenses' | 'other',
  enable?: boolean
): User {
  const currentPerms = getWorkerPermissions(worker);
  const keys = PERMISSION_DEFINITIONS.filter((p) => p.category === category).map((p) => p.key);
  
  // If enable flag is not explicitly passed, toggle based on whether all are already enabled
  const areAllEnabled = keys.every((k) => currentPerms[k]);
  const shouldEnable = enable !== undefined ? enable : !areAllEnabled;

  const updatedPerms = { ...currentPerms };
  keys.forEach((k) => {
    updatedPerms[k] = shouldEnable;
  });

  // Track assigned role badges in assignedRoles array
  const categoryLabels: Record<string, string> = {
    sales: 'Sales Role',
    stockIns: 'Stock Ins Role',
    stockSetup: 'Stock Setup Role',
    expenses: 'Expenses Role',
    other: 'Other Roles',
  };
  const categoryLabel = categoryLabels[category];
  const existingAssigned = worker.assignedRoles || [];
  let updatedAssigned = [...existingAssigned];
  if (shouldEnable) {
    if (!updatedAssigned.includes(categoryLabel)) {
      updatedAssigned.push(categoryLabel);
    }
  } else {
    updatedAssigned = updatedAssigned.filter((r) => r !== categoryLabel);
  }

  return {
    ...worker,
    assignedRoles: updatedAssigned,
    permissions: updatedPerms,
  };
}

/**
 * Friendly readable module tab labels
 */
export const TAB_LABELS: Record<TabKey, string> = {
  pos: 'Point of Sale (POS)',
  inventory: 'Inventory Control',
  purchasing: 'Purchase Orders & Receiving',
  stocktake: 'Physical Stock Audit',
  contacts: 'Customers & Suppliers',
  cashmanagement: 'Cash Drawer & Finance',
  cashinhand: 'Cash In-Hand',
  bankaccounts: 'Bank Accounts',
  expenses: 'Business Expenses',
  attendance: 'Staff Attendance & Commissions',
  reports: 'Financial Reports & Analytics',
  mysales: 'My Sales & Own Receipts',
  onlinestore: 'Online Storefront',
  onlineorders: 'Online Orders & Delivery',
  settings: 'System & KRA Fiscal Settings',
  auditlogs: 'Worker Role Authorization Audit Trail',
  menu: 'App Menu',
  about: 'About Us & Why Choose Us',
};

/* ============================================================================
 * CANONICAL DEDUPLICATED WORKER PERMISSION SCHEMA (30 Unique Toggles)
 * Single source of truth for Staff & Attendance per-worker permission editors.
 * Maps legacy / duplicate flags on load so existing worker configs are preserved
 * and mirrors them on save so every existing screen continues working unchanged.
 * ============================================================================ */

export type CanonicalPermissionGroupId =
  | 'sales_history'
  | 'pricing_margins'
  | 'expenses'
  | 'stock_suppliers';

export type CanonicalPermissionKey =
  // Sales & History (12)
  | 'canViewOwnSales'
  | 'canViewTodaySales'
  | 'canViewTodayShiftTotal'
  | 'canViewAllSales'
  | 'canViewDateRanges'
  | 'canViewTotalRevenue'
  | 'canViewAllReports'
  | 'canExportReports'
  | 'canViewCreditCustomers'
  | 'canViewAccountBalance'
  | 'canPreviewReceipt'
  | 'requireReferenceForDigitalSales'
  // Pricing & Margins (7)
  | 'canViewBuyingPrices'
  | 'canViewProfitAndMargins'
  | 'canViewBankAndTillStatement'
  | 'canViewWagesAndCommissions'
  | 'canApplyDiscounts'
  | 'canGiveUnlimitedDiscounts'
  | 'canBackdateEntries'
  // Expenses (4)
  | 'canAddDailyExpense'
  | 'canViewOwnExpenses'
  | 'canViewAllExpenses'
  | 'canEditOrDeleteExpenses'
  // Stock & Suppliers (11)
  | 'canViewSupplierBills'
  | 'canDeleteSupplierBills'
  | 'canViewSupplierBalances'
  | 'canCreatePurchaseOrders'
  | 'canRecordSupplierPayments'
  | 'canBulkImportProducts'
  | 'canQuickRestock'
  | 'canPerformStockCounts'
  | 'canViewAllStockLogs'
  | 'canReturnStocks'
  | 'canGenerateBarcode';

export type CanonicalPermissionsMap = Record<CanonicalPermissionKey, boolean>;

export interface CanonicalPermissionDefinition {
  key: CanonicalPermissionKey;
  group: CanonicalPermissionGroupId;
  label: string;
  description: string;
  defaultValue: boolean;
}

export interface CanonicalPermissionGroup {
  id: CanonicalPermissionGroupId;
  title: string;
  accent: 'emerald' | 'indigo' | 'amber' | 'sky';
  items: CanonicalPermissionDefinition[];
}

export const CANONICAL_PERMISSION_GROUPS: CanonicalPermissionGroup[] = [
  {
    id: 'sales_history',
    title: 'Sales & History',
    accent: 'emerald',
    items: [
      {
        key: 'canViewOwnSales',
        group: 'sales_history',
        label: 'My Sales & Receipts',
        description: 'View receipts and items sold by this worker.',
        defaultValue: true,
      },
      {
        key: 'canViewTodaySales',
        group: 'sales_history',
        label: "View Today's Sales",
        description: "Allow viewing today's sales and receipts without entering Store Owner PIN.",
        defaultValue: true,
      },
      {
        key: 'canViewTodayShiftTotal',
        group: 'sales_history',
        label: 'Today Shift Total',
        description: 'View own Cash / M-Pesa total for today to balance the till.',
        defaultValue: true,
      },
      {
        key: 'canViewAllSales',
        group: 'sales_history',
        label: 'View All Store Sales',
        description: "View all workers' sales and receipts across the store.",
        defaultValue: false,
      },
      {
        key: 'canViewDateRanges',
        group: 'sales_history',
        label: 'View Previous Sales / Date Ranges',
        description: 'Browse Yesterday, Week, Month, custom date ranges, and past daily summaries.',
        defaultValue: false,
      },
      {
        key: 'canViewTotalRevenue',
        group: 'sales_history',
        label: 'View Total Revenue',
        description: 'Show total revenue amounts in sales and report screens.',
        defaultValue: false,
      },
      {
        key: 'canViewAllReports',
        group: 'sales_history',
        label: 'Access All Reports',
        description: 'Open specialized reports (Sale Report, All Transactions, Payment Modes, Discounts).',
        defaultValue: false,
      },
      {
        key: 'canExportReports',
        group: 'sales_history',
        label: 'Export & Download Reports',
        description: 'Show CSV / PDF / Print / Download actions on reports.',
        defaultValue: false,
      },
      {
        key: 'canViewCreditCustomers',
        group: 'sales_history',
        label: 'View Customers on Credit',
        description: 'View credit sales, outstanding balances, and customer debt lists.',
        defaultValue: false,
      },
      {
        key: 'canViewAccountBalance',
        group: 'sales_history',
        label: 'View Account Balance & Transfers',
        description: 'Show store wallet / till balance card and transfer actions.',
        defaultValue: false,
      },
      {
        key: 'canPreviewReceipt',
        group: 'sales_history',
        label: 'Can preview receipt',
        description: 'Preview, print, and share customer receipts.',
        defaultValue: true,
      },
      {
        key: 'requireReferenceForDigitalSales',
        group: 'sales_history',
        label: 'Require Reference No. for Bank/Mobile Sales',
        description: 'Block checkout until a Reference / Receipt No. is entered for Bank, Cheque, or Mobile / M-Pesa sales.',
        defaultValue: false,
      },
    ],
  },
  {
    id: 'pricing_margins',
    title: 'Pricing & Margins',
    accent: 'indigo',
    items: [
      {
        key: 'canViewBuyingPrices',
        group: 'pricing_margins',
        label: 'View Buying Prices (BP)',
        description: 'See item Buying Price (BP) in inventory and stock-in screens.',
        defaultValue: false,
      },
      {
        key: 'canViewProfitAndMargins',
        group: 'pricing_margins',
        label: 'Profit, Margins & Stock Value',
        description: 'Access Bill Wise Profit, P&L, margin %, and stock value.',
        defaultValue: false,
      },
      {
        key: 'canViewBankAndTillStatement',
        group: 'pricing_margins',
        label: 'Bank & Till Statement',
        description: 'Access Bank Statement, Cashflow, and M-Pesa reconciliation.',
        defaultValue: false,
      },
      {
        key: 'canViewWagesAndCommissions',
        group: 'pricing_margins',
        label: 'Wages & Commissions Report',
        description: 'Access Workers Wages & Commissions statement.',
        defaultValue: false,
      },
      {
        key: 'canApplyDiscounts',
        group: 'pricing_margins',
        label: 'Apply Discounts at Checkout',
        description: 'Apply item or cart discounts on the Sell screen (up to 10%).',
        defaultValue: false,
      },
      {
        key: 'canGiveUnlimitedDiscounts',
        group: 'pricing_margins',
        label: 'Allow Unlimited Discounts',
        description: 'Apply discounts above 10% without Owner PIN override.',
        defaultValue: false,
      },
      {
        key: 'canBackdateEntries',
        group: 'pricing_margins',
        label: 'Can backdate entries',
        description: 'Record sales or entries with a past transaction date.',
        defaultValue: false,
      },
    ],
  },
  {
    id: 'expenses',
    title: 'Expenses',
    accent: 'amber',
    items: [
      {
        key: 'canAddDailyExpense',
        group: 'expenses',
        label: 'Add Daily Expense',
        description: 'Log new daily shop expenses and petty cash entries.',
        defaultValue: false,
      },
      {
        key: 'canViewOwnExpenses',
        group: 'expenses',
        label: 'View Own Expenses',
        description: 'See expenses recorded by this worker only.',
        defaultValue: false,
      },
      {
        key: 'canViewAllExpenses',
        group: 'expenses',
        label: 'View All Store Expenses',
        description: "See every worker's and store overhead expense entries.",
        defaultValue: false,
      },
      {
        key: 'canEditOrDeleteExpenses',
        group: 'expenses',
        label: 'Edit or Delete Expenses',
        description: 'Modify, deduplicate, or delete expense entries.',
        defaultValue: false,
      },
    ],
  },
  {
    id: 'stock_suppliers',
    title: 'Stock & Suppliers',
    accent: 'sky',
    items: [
      {
        key: 'canViewSupplierBills',
        group: 'stock_suppliers',
        label: 'View Supplier Bills & Items',
        description: 'View supplier bill lists, PO details, and itemized breakdowns.',
        defaultValue: false,
      },
      {
        key: 'canDeleteSupplierBills',
        group: 'stock_suppliers',
        label: 'Delete Supplier Bills',
        description: 'Delete supplier bills and purchase order records.',
        defaultValue: false,
      },
      {
        key: 'canViewSupplierBalances',
        group: 'stock_suppliers',
        label: 'View Supplier Payables & Balances',
        description: 'Show Received Stock & Bills, Payables Due, and supplier balances.',
        defaultValue: false,
      },
      {
        key: 'canCreatePurchaseOrders',
        group: 'stock_suppliers',
        label: 'Create Purchase Orders',
        description: 'Open Order From Supplier and submit new purchase orders.',
        defaultValue: false,
      },
      {
        key: 'canRecordSupplierPayments',
        group: 'stock_suppliers',
        label: 'Record Payment - Out',
        description: 'Record and save supplier payments out.',
        defaultValue: false,
      },
      {
        key: 'canBulkImportProducts',
        group: 'stock_suppliers',
        label: 'Bulk Import Products',
        description: 'Use Spreadsheet & Bulk Product Importer (CSV / Sheet).',
        defaultValue: false,
      },
      {
        key: 'canQuickRestock',
        group: 'stock_suppliers',
        label: 'Allow Quick Restock (+ Stock)',
        description: 'Use + Stock, quick restock while selling, and stock adjustments.',
        defaultValue: false,
      },
      {
        key: 'canPerformStockCounts',
        group: 'stock_suppliers',
        label: 'Perform Stock Counts',
        description: 'Allow opening Stock Count / Physical Count mode and submitting counted quantities.',
        defaultValue: false,
      },
      {
        key: 'canViewAllStockLogs',
        group: 'stock_suppliers',
        label: 'View All Workers Stock Logs',
        description: 'View stock count, restock, adjustment, and return logs submitted by all workers in this store.',
        defaultValue: false,
      },
      {
        key: 'canReturnStocks',
        group: 'stock_suppliers',
        label: 'Can return stocks',
        description: 'Process customer returns, refunds, and credit notes.',
        defaultValue: false,
      },
      {
        key: 'canGenerateBarcode',
        group: 'stock_suppliers',
        label: 'Can generate barcodes',
        description: 'Generate barcodes and print item labels.',
        defaultValue: false,
      },
    ],
  },
];

export const CANONICAL_PERMISSION_DEFINITIONS: CanonicalPermissionDefinition[] =
  CANONICAL_PERMISSION_GROUPS.flatMap((g) => g.items);

export const DEFAULT_EMPTY_CANONICAL_PERMISSIONS: CanonicalPermissionsMap = {
  canViewOwnSales: true,
  canViewTodaySales: true,
  canViewTodayShiftTotal: true,
  canViewAllSales: false,
  canViewDateRanges: false,
  canViewTotalRevenue: false,
  canViewAllReports: false,
  canExportReports: false,
  canViewCreditCustomers: false,
  canViewAccountBalance: false,
  canPreviewReceipt: false,
  canViewBuyingPrices: false,
  canViewProfitAndMargins: false,
  canViewBankAndTillStatement: false,
  canViewWagesAndCommissions: false,
  canApplyDiscounts: false,
  canGiveUnlimitedDiscounts: false,
  canBackdateEntries: false,
  canAddDailyExpense: false,
  canViewOwnExpenses: false,
  canViewAllExpenses: false,
  canEditOrDeleteExpenses: false,
  canViewSupplierBills: false,
  canDeleteSupplierBills: false,
  canViewSupplierBalances: false,
  canCreatePurchaseOrders: false,
  canRecordSupplierPayments: false,
  canBulkImportProducts: false,
  canQuickRestock: false,
  canPerformStockCounts: false,
  canViewAllStockLogs: false,
  canReturnStocks: false,
  canGenerateBarcode: false,
  requireReferenceForDigitalSales: false,
};

export interface CanonicalRolePreset {
  id: 'sales_cashier' | 'senior_clerk' | 'store_manager';
  label: string;
  description: string;
  permissions: CanonicalPermissionsMap;
}

export const CANONICAL_ROLE_PRESETS: CanonicalRolePreset[] = [
  {
    id: 'sales_cashier',
    label: 'Sales Cashier',
    description: 'Own sales, today shift total, and receipt preview only',
    permissions: {
      ...DEFAULT_EMPTY_CANONICAL_PERMISSIONS,
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canPreviewReceipt: true,
    },
  },
  {
    id: 'senior_clerk',
    label: 'Senior Clerk',
    description: 'Cashier + Add & View Own Expenses',
    permissions: {
      ...DEFAULT_EMPTY_CANONICAL_PERMISSIONS,
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canPreviewReceipt: true,
      canAddDailyExpense: true,
      canViewOwnExpenses: true,
    },
  },
  {
    id: 'store_manager',
    label: 'Store Manager',
    description: 'Senior Clerk + View All Sales & All Expenses (profits/bank/wages & edit/delete OFF)',
    permissions: {
      ...DEFAULT_EMPTY_CANONICAL_PERMISSIONS,
      canViewOwnSales: true,
      canViewTodaySales: true,
      canViewTodayShiftTotal: true,
      canViewAllSales: true,
      canPreviewReceipt: true,
      canAddDailyExpense: true,
      canViewOwnExpenses: true,
      canViewAllExpenses: true,
    },
  },
];

/**
 * Reads a worker record and collapses legacy/duplicate permission keys into
 * the single canonical 30-toggle schema without losing existing ON flags.
 */
export function getCanonicalPermissionsForUser(user?: User | null): CanonicalPermissionsMap {
  if (!user) return { ...DEFAULT_EMPTY_CANONICAL_PERMISSIONS };
  const fp = getWorkerFinancialPermissions(user);
  const perms = getWorkerPermissions(user);
  const rawFp = (user as any).financialPermissions || {};
  const rawPerms = (user as any).permissions || {};

  // Merge date ranges & legacy previous sales without dropping existing true values
  const hasExplicitDateRanges =
    typeof rawFp.canViewDateRanges === 'boolean' || typeof user.canViewDateRanges === 'boolean';
  const resolvedDateRanges = hasExplicitDateRanges
    ? Boolean(
        (typeof rawFp.canViewDateRanges === 'boolean'
          ? rawFp.canViewDateRanges
          : user.canViewDateRanges) ||
          (typeof rawFp.canViewPreviousSales === 'boolean'
            ? rawFp.canViewPreviousSales
            : user.canViewPreviousSales)
      )
    : Boolean(fp.canViewDateRanges || fp.canViewPreviousSales || user.canViewPreviousSales);

  // Merge total revenue & legacy total sales amount
  const resolvedTotalRevenue = Boolean(
    rawFp.canViewTotalRevenue === true ||
      user.canViewTotalRevenue === true ||
      (rawFp.canViewTotalRevenue === undefined &&
        user.canViewTotalRevenue === undefined &&
        (perms.canViewTotalSalesAmount || rawPerms.canViewTotalSalesAmount === true))
  );

  // Merge checkout discounts & legacy canGiveDiscounts
  const resolvedApplyDiscounts = Boolean(
    fp.canApplyDiscounts ||
      user.canApplyDiscounts === true ||
      (rawFp.canApplyDiscounts === undefined &&
        user.canApplyDiscounts === undefined &&
        perms.canGiveDiscounts)
  );

  // Merge add daily expense & legacy canAddExpenses
  const resolvedAddExpense = Boolean(
    fp.canAddDailyExpense ||
      (rawFp.canAddDailyExpense === undefined && perms.canAddExpenses)
  );

  return {
    // Sales & History
    canViewOwnSales: Boolean(fp.canViewOwnSales),
    canViewTodaySales: Boolean(fp.canViewTodaySales),
    canViewTodayShiftTotal: Boolean(fp.canViewTodayShiftTotal),
    canViewAllSales: Boolean(fp.canViewAllSales),
    canViewDateRanges: resolvedDateRanges,
    canViewTotalRevenue: resolvedTotalRevenue,
    canViewAllReports: Boolean(fp.canViewAllReports),
    canExportReports: Boolean(fp.canExportReports),
    canViewCreditCustomers: Boolean(fp.canViewCreditCustomers),
    canViewAccountBalance: Boolean(fp.canViewAccountBalance),
    canPreviewReceipt: Boolean(perms.canPreviewReceipt),
    requireReferenceForDigitalSales: Boolean(fp.requireReferenceForDigitalSales),
    // Pricing & Margins
    canViewBuyingPrices: Boolean(fp.canViewBuyingPrices),
    canViewProfitAndMargins: Boolean(fp.canViewProfitAndMargins),
    canViewBankAndTillStatement: Boolean(fp.canViewBankAndTillStatement),
    canViewWagesAndCommissions: Boolean(fp.canViewWagesAndCommissions),
    canApplyDiscounts: resolvedApplyDiscounts,
    canGiveUnlimitedDiscounts: Boolean(perms.canGiveUnlimitedDiscounts),
    canBackdateEntries: Boolean(perms.canBackdateEntries),
    // Expenses
    canAddDailyExpense: resolvedAddExpense,
    canViewOwnExpenses: Boolean(fp.canViewOwnExpenses),
    canViewAllExpenses: Boolean(fp.canViewAllExpenses),
    canEditOrDeleteExpenses: Boolean(fp.canEditOrDeleteExpenses),
    // Stock & Suppliers
    canViewSupplierBills: Boolean(fp.canViewSupplierBills),
    canDeleteSupplierBills: Boolean(fp.canDeleteSupplierBills),
    canViewSupplierBalances: Boolean(fp.canViewSupplierBalances),
    canCreatePurchaseOrders: Boolean(fp.canCreatePurchaseOrders),
    canRecordSupplierPayments: Boolean(fp.canRecordSupplierPayments),
    canBulkImportProducts: Boolean(fp.canBulkImportProducts),
    canQuickRestock: Boolean(fp.canQuickRestock),
    canPerformStockCounts: Boolean(fp.canPerformStockCounts),
    canViewAllStockLogs: Boolean(fp.canViewAllStockLogs),
    canReturnStocks: Boolean(perms.canReturnStocks),
    canGenerateBarcode: Boolean(perms.canGenerateBarcode),
  };
}

/**
 * Applies a canonical permission patch to a worker record, mirroring legacy/duplicate
 * fields cleanly so all existing screens stay in sync. Never elevates a non-owner worker to Admin.
 */
export function applyCanonicalPermissionUpdate(
  user: User,
  patch: Partial<CanonicalPermissionsMap>
): User {
  const current = getCanonicalPermissionsForUser(user);
  const next: CanonicalPermissionsMap = { ...current, ...patch };
  const anyExpense = Boolean(
    next.canAddDailyExpense ||
      next.canViewOwnExpenses ||
      next.canViewAllExpenses ||
      next.canEditOrDeleteExpenses
  );

  const nextFinancial: WorkerFinancialPermissions = {
    canViewOwnSales: next.canViewOwnSales,
    canViewTodaySales: next.canViewTodaySales,
    canViewTodayShiftTotal: next.canViewTodayShiftTotal,
    canViewAllReports: next.canViewAllReports,
    canViewPreviousSales: next.canViewDateRanges,
    canViewDateRanges: next.canViewDateRanges,
    canViewTotalRevenue: next.canViewTotalRevenue,
    canExportReports: next.canExportReports,
    canViewCreditCustomers: next.canViewCreditCustomers,
    canViewAccountBalance: next.canViewAccountBalance,
    canViewAllSales: next.canViewAllSales,
    canViewBuyingPrices: next.canViewBuyingPrices,
    canViewProfitAndMargins: next.canViewProfitAndMargins,
    canViewBankAndTillStatement: next.canViewBankAndTillStatement,
    canViewWagesAndCommissions: next.canViewWagesAndCommissions,
    canManageExpenses: anyExpense,
    canAddDailyExpense: next.canAddDailyExpense,
    canViewOwnExpenses: next.canViewOwnExpenses,
    canViewAllExpenses: next.canViewAllExpenses,
    canEditOrDeleteExpenses: next.canEditOrDeleteExpenses,
    canViewSupplierBills: next.canViewSupplierBills,
    canDeleteSupplierBills: next.canDeleteSupplierBills,
    canViewSupplierBalances: next.canViewSupplierBalances,
    canCreatePurchaseOrders: next.canCreatePurchaseOrders,
    canRecordSupplierPayments: next.canRecordSupplierPayments,
    canBulkImportProducts: next.canBulkImportProducts,
    canQuickRestock: next.canQuickRestock,
    canPerformStockCounts: next.canPerformStockCounts,
    canViewAllStockLogs: next.canViewAllStockLogs,
    canApplyDiscounts: next.canApplyDiscounts,
    requireReferenceForDigitalSales: next.requireReferenceForDigitalSales,
  };

  const baseLegacy = getWorkerPermissions(user);
  const nextLegacy: WorkerPermissions = {
    ...baseLegacy,
    canViewOwnSales: next.canViewOwnSales,
    canViewAllSales: next.canViewAllSales,
    canViewTotalSalesAmount: next.canViewTotalRevenue,
    canPreviewReceipt: next.canPreviewReceipt,
    canGiveDiscounts: next.canApplyDiscounts,
    canGiveUnlimitedDiscounts: next.canGiveUnlimitedDiscounts,
    canBackdateEntries: next.canBackdateEntries,
    canAddExpenses: next.canAddDailyExpense,
    canManageExpenses: anyExpense,
    canReturnStocks: next.canReturnStocks,
    canGenerateBarcode: next.canGenerateBarcode,
    canViewBuyingPricesAndProfit: next.canViewBuyingPrices && next.canViewProfitAndMargins,
    canViewFinancialReports:
      next.canViewAllReports ||
      next.canViewProfitAndMargins ||
      next.canViewBankAndTillStatement ||
      next.canViewWagesAndCommissions,
    ...(typeof patch.canPerformStockCounts === 'boolean'
      ? { canCountUpdateStockBalance: next.canPerformStockCounts }
      : {}),
    ...(typeof patch.canViewSupplierBills === 'boolean'
      ? { canViewManageSupplies: next.canViewSupplierBills }
      : {}),
    ...(typeof patch.canCreatePurchaseOrders === 'boolean'
      ? { canManageSupplierOrders: next.canCreatePurchaseOrders }
      : {}),
  };

  return {
    ...user,
    financialPermissions: nextFinancial,
    permissions: nextLegacy,
    // Mirror top-level flags expected by Firestore rules & report/inventory guards
    canViewTodaySales: next.canViewTodaySales,
    canViewPreviousSales: next.canViewDateRanges,
    canViewDateRanges: next.canViewDateRanges,
    canViewTotalRevenue: next.canViewTotalRevenue,
    canViewAllReports: next.canViewAllReports,
    canExportReports: next.canExportReports,
    canViewCreditCustomers: next.canViewCreditCustomers,
    canViewAccountBalance: next.canViewAccountBalance,
    canViewSupplierBills: next.canViewSupplierBills,
    canDeleteSupplierBills: next.canDeleteSupplierBills,
    canViewSupplierBalances: next.canViewSupplierBalances,
    canCreatePurchaseOrders: next.canCreatePurchaseOrders,
    canRecordSupplierPayments: next.canRecordSupplierPayments,
    canBulkImportProducts: next.canBulkImportProducts,
    canQuickRestock: next.canQuickRestock,
    canPerformStockCounts: next.canPerformStockCounts,
    canViewAllStockLogs: next.canViewAllStockLogs,
    canApplyDiscounts: next.canApplyDiscounts,
    requireReferenceForDigitalSales: next.requireReferenceForDigitalSales,
    updatedAt: new Date().toISOString(),
  };
}
