export type CoreStoreRole =
  | 'Admin'
  | 'Manager'
  | 'Cashier'
  | 'Inventory Staff'
  | 'Sales Role'
  | 'Stock Ins Role'
  | 'Stock Setup Role'
  | 'Expenses Role';

export type Granular21Role =
  // 5 Sales Roles
  | 'Can make sales'
  | 'Can make / manage customers orders'
  | 'Can update sales order status'
  | 'Can view and manage customers'
  | 'Can enable sales commission'
  // 4 Stock Ins Roles
  | 'Can add stock in'
  | 'Can make/manage orders to suppliers'
  | 'Can view and manage supplies'
  | 'Can add bad stock'
  // 4 Stock Setup Roles
  | 'Can add new products'
  | 'Can creat offers'
  | 'Can view items out of stock'
  | 'Can count and update stock balance'
  // 1 Expenses Role
  | 'Can add expenses'
  // 7 Other System Roles
  | 'can give discounts'
  | 'Can edit daily entries'
  | 'Can delete daily entries'
  | 'Can backdate entries'
  | 'Can return stocks'
  | 'Can generate barcode'
  | 'Can preview receipt'
  | 'Can previer receipt'
  // 4 Granular Retail & Security Controls (25 Total)
  | 'View total sales amount'
  | 'Can reprint receipt'
  | 'Can view stock balance'
  | 'Can give unlimited discounts';

export type Granular25Role = Granular21Role;

export type Role = CoreStoreRole | Granular21Role | (string & {});

export type CommissionType = 'percentage' | 'tiered' | 'fixed_per_sale' | 'profit_share';

export type PayType = 'monthly' | 'daily' | 'hourly';
export type PayCycle = 'Monthly' | 'Weekly' | 'Bi-Weekly' | 'Daily';

export interface CommissionTier {
  minSales: number;
  maxSales?: number;
  rate: number; // percentage e.g. 5, 7.5, 10
}

export interface WorkerPermissions {
  // SALES ROLE
  canMakeSales: boolean;
  canManageCustomerOrders: boolean;
  canUpdateSalesOrderStatus: boolean;
  canViewTotalSalesAmount: boolean;
  canViewManageCustomers: boolean;
  canReprintReceipt: boolean;
  canEnableSalesCommission: boolean;

  // STOCK & SUPPLIERS ROLES
  canAddStockIn: boolean;
  canManageSupplierOrders: boolean;
  canViewManageSupplies: boolean;
  canAddBadStock: boolean;

  // STOCK SETUP ROLES
  canAddNewProducts: boolean;
  canCreateOffers: boolean;
  canViewStockBalance: boolean;
  canViewOutOfStock: boolean;
  canCountUpdateStockBalance: boolean;

  // EXPENSES & GUARDS ROLES
  canAddExpenses: boolean;
  canGiveDiscounts: boolean;
  canGiveUnlimitedDiscounts: boolean;
  canEditDailyEntries: boolean;
  canDeleteDailyEntries: boolean;
  canBackdateEntries: boolean;
  canReturnStocks: boolean;
  canGenerateBarcode: boolean;
  canPreviewReceipt: boolean;

  // PER-WORKER SALES & FINANCIAL ACCESS TOGGLES (Owner-controlled)
  canViewOwnSales: boolean;              // default: true  — see own sales & receipts
  canViewAllSales: boolean;              // default: false — see full store sales history
  canViewFinancialReports: boolean;      // default: false — Bank Statement, Sale Report, Bill Wise Profit, Workers Wages
  canViewBuyingPricesAndProfit: boolean; // default: false — BP, stock value, profit margins
  canManageExpenses: boolean;            // default: false — add/view shop expenses
}

export interface WorkerFinancialPermissions {
  // Financial & Reports
  canViewOwnSales: boolean;             // default: true  — receipts & items sold by themselves
  canViewTodaySales: boolean;           // default: true  — view today's sales & receipts without Store Owner PIN
  canViewTodayShiftTotal: boolean;      // default: true  — own cash/M-Pesa total for today
  canViewAllReports: boolean;           // default: false — master toggle to open Specialized Report Views
  canViewPreviousSales: boolean;        // default: false — browse previous dates & receipts in Sale Report
  canViewAccountBalance: boolean;       // default: false — show store wallet/till balance card & View & Transfer
  canViewTotalRevenue: boolean;         // default: false — show Total Revenue amounts in reports
  canViewDateRanges: boolean;           // default: false — allow changing Start/End dates and browsing previous days' history
  canExportReports: boolean;            // default: false — show CSV / PDF / Print / Download buttons on report headers
  canViewCreditCustomers: boolean;      // default: false — view credit sales, outstanding balances, and customer debt lists
  canViewAllSales: boolean;             // default: false — all workers' sales and receipts
  canViewBuyingPrices: boolean;         // default: false — item Buying Price (BP) in inventory & stock-in
  canViewProfitAndMargins: boolean;     // default: false — Bill Wise Profit, Profit Est., Stock Value
  canViewBankAndTillStatement: boolean; // default: false — Bank Statement / M-Pesa reconciliation
  canViewWagesAndCommissions: boolean;  // default: false — Workers Wages & Commissions report

  // Split Expense Controls
  canManageExpenses: boolean;           // legacy summary flag (true if any expense flag is enabled)
  canAddDailyExpense: boolean;          // default: false — record new daily shop expenses
  canViewOwnExpenses: boolean;          // default: false — view expenses personally recorded
  canViewAllExpenses: boolean;          // default: false — view all workers' expenses
  canEditOrDeleteExpenses: boolean;     // default: false — edit or delete expense entries

  // Suppliers, Payments Out & Bulk Import (all default: false)
  canViewSupplierBills: boolean;        // default: false — view bill lists & View Items
  canDeleteSupplierBills: boolean;      // default: false — delete supplier bills / POs
  canViewSupplierBalances: boolean;     // default: false — view Received Stock & Bills, Payables Due, Debit Notes & supplier balances
  canCreatePurchaseOrders: boolean;     // default: false — Order From Supplier / Submit Order
  canRecordSupplierPayments: boolean;   // default: false — Record Payment - Out / Save Payment Out
  canBulkImportProducts: boolean;       // default: false — Spreadsheet & Bulk Product Importer
  canQuickRestock: boolean;             // default: false — + Stock button, quick restock while selling & stock adjustments
  canPerformStockCounts: boolean;       // default: false — open Stock Count / Physical Count mode & submit counted quantities
  canViewAllStockLogs: boolean;         // default: false — view stock count, restock, adjustment & return logs from all workers
  canApplyDiscounts: boolean;           // default: false — item or cart discounts & markdowns on the Sell screen
  requireReferenceForDigitalSales: boolean; // default: false — require Reference / Receipt No. for Bank/Cheque/Mobile sales
}

export interface User {
  id: string;
  name: string;
  username?: string;
  accountType?: string;
  role: Role; // Primary / display role
  roles?: Role[]; // Multiple assigned roles (supports assigning multiple roles to a single worker, up to all 25+ roles simultaneously!)
  assignedRoles?: string[]; // Backwards-compatible alias for roles array
  email: string;
  pin: string;
  avatar?: string;
  phone?: string;
  status?: 'active' | 'inactive';
  isActive?: boolean;
  isAdmin?: boolean;
  department?: string;
  hireDate?: string;
  notes?: string;
  customRoleTitle?: string;
  permissions?: Partial<WorkerPermissions>;
  financialPermissions?: Partial<WorkerFinancialPermissions>;
  canViewTodaySales?: boolean;     // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewAllReports?: boolean;     // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewPreviousSales?: boolean; // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewAccountBalance?: boolean; // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewTotalRevenue?: boolean;   // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewDateRanges?: boolean;     // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canExportReports?: boolean;      // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewCreditCustomers?: boolean; // top-level mirror persisted on stores/{storeId}/workers/{workerId}
  canViewSupplierBills?: boolean;
  canDeleteSupplierBills?: boolean;
  canViewSupplierBalances?: boolean;
  canCreatePurchaseOrders?: boolean;
  canRecordSupplierPayments?: boolean;
  canBulkImportProducts?: boolean;
  canQuickRestock?: boolean;
  canPerformStockCounts?: boolean;
  canViewAllStockLogs?: boolean;
  canApplyDiscounts?: boolean;
  requireReferenceForDigitalSales?: boolean;
  commissionRate?: number; // percentage e.g. 5 for 5%
  commissionType?: CommissionType; // 'percentage' | 'tiered' | 'fixed_per_sale' | 'profit_share'
  fixedCommissionPerSale?: number; // e.g. KSh 50 per sale
  commissionTiers?: CommissionTier[]; // e.g. [{minSales: 0, maxSales: 30000, rate: 5}, {minSales: 30000, maxSales: 70000, rate: 7.5}, {minSales: 70000, rate: 10}]
  dailySalesTarget?: number; // e.g. 25000
  profitShareRate?: number; // percentage of gross profit e.g. 15%
  biometricEnrolled?: boolean; // Fingerprint / Touch ID biometric authentication enabled
  biometricEnrolledAt?: string; // Timestamp of biometric registration
  payType?: PayType; // 'monthly' | 'daily' | 'hourly'
  payCycle?: PayCycle; // 'Monthly' | 'Weekly' | 'Bi-Weekly' | 'Daily'
  basePayRate?: number; // Monthly salary, daily shift wage, or hourly rate in KSh
  fixedAllowance?: number; // Recurring transport/lunch/housing allowance in KSh
  assignedBranchIds?: string[]; // Cloud storeIds across Multi-Branch Business Group
  updatedAt?: string;
}

export type PaymentMethod =
  | 'cash'
  | 'credit_card'
  | 'cheque'
  | 'mpesa'
  | 'upi'
  | 'bank_transfer'
  | 'Bank'
  | 'wallet'
  | 'credit';

export interface PaymentBreakdown {
  method: PaymentMethod;
  amount: number;
  reference?: string; // Cheque #, M-Pesa Code, UPI Ref, etc.
  bankAccountId?: string;
  bankAccountName?: string;
}

export type KraTaxClassification = 'Standard VAT (16%)' | 'Zero-Rated (0%)' | 'Exempt' | 'Turnover Tax / Non-VAT';

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  subcategory: string;
  sizeCapacity: string; // e.g. "500ml", "1kg", "XL", "128GB"
  description: string;
  costPrice: number;
  buyingPrice?: number;
  sellingPrice: number;
  wholesalePrice?: number;
  profitMargin?: number;
  stockQuantity: number;
  stock?: number;
  minStockAlert: number;
  unit: string; // "pcs", "kg", "liters", "boxes"
  supplierId: string;
  supplierName: string;
  imageUrl?: string;
  storeStock?: Record<string, number>; // Mapping from store location ID to stock quantity
  kraTaxType?: KraTaxClassification;
  expiryDate?: string; // Optional YYYY-MM-DD expiry date for perishable or tracked inventory
  storeId?: string;
  workerId?: string;
  workerName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  lineId?: string; // Unique key per cart line (e.g. `${productId}::${unitPrice}`) so split prices stay separate
  product: Product;
  quantity: number;
  unitPrice: number;
  originalPrice?: number; // Catalog/standard unit price before a one-time sale override
  soldPrice?: number; // Effective unit price applied for this sale only
  priceTier?: 'retail' | 'wholesale';
  discount: number; // percentage or fixed amount
  total: number;
  freeQuantity?: number;
  customCount?: number;
  taxModeOnRate?: 'inclusive' | 'exclusive';
}

export interface CustomerContactItem {
  id: string;
  name: string; // Contact person or label e.g. "Main Office", "WhatsApp Direct", "Procurement Agent", "Accounts"
  phone: string;
  email?: string;
  role?: string; // e.g. "Primary", "Alternative", "Purchaser", "Finance", "Manager", "Store Delivery"
  isPrimary?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  contactsList?: CustomerContactItem[]; // Associated contacts, alternative numbers, or branch contacts
  totalPurchases: number;
  currentBalanceDue: number; // For credit / partial payments
  depositBalance?: number; // Advance customer deposit / store credit wallet balance
  debtBalance?: number;
  creditDueDate?: string; // YYYY-MM-DD payment deadline for active credit balance
  creditDueTime?: string; // Optional HH:mm payment time limit
  kraPin?: string; // Tax PIN / KRA PIN for invoice
  creditLimit?: number; // Maximum allowed credit balance
  customerType?: 'Individual' | 'Wholesaler' | 'Corporate' | 'VIP';
  notes?: string;
  storeId?: string;
  workerId?: string;
  workerName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CustomerDepositEntryType =
  | 'deposit'
  | 'partial_payment'
  | 'deposit_applied'
  | 'refund_credit';

export interface CustomerDepositRecord {
  id: string;
  receiptRef: string; // e.g. "DEP-20261126-401" or "PAY-20261126-102"
  type: CustomerDepositEntryType;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  amount: number;
  paymentMethod: PaymentMethod | 'store_credit';
  referenceNo?: string;
  linkedTransactionId?: string;
  linkedReceiptNumber?: string;
  balanceAfterDebt?: number;
  depositBalanceAfter?: number;
  notes?: string;
  recordedBy: string;
  date: string; // ISO string
  updatedAt?: string;
}

export type ComplaintStatus = 'Open' | 'In Review' | 'Resolved' | 'Escalated';
export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type ComplaintCategory =
  | 'Product Quality / Defect'
  | 'Wrong / Missing Item'
  | 'Pricing / Billing'
  | 'Delivery / Service'
  | 'Warranty / Return'
  | 'Other';

export interface CustomerComplaint {
  id: string;
  complaintNumber: string; // e.g. "CMP-2026-0041"
  customerId: string;
  customerName: string;
  customerPhone?: string;
  linkedTransactionId?: string;
  linkedReceiptNumber?: string;
  productId?: string;
  productName?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  subject: string;
  description: string;
  resolutionNotes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  assignedTo?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ReturnRestockCondition = 'resellable' | 'damaged';
export type ReturnRefundMode =
  | 'cash'
  | 'mpesa'
  | 'store_deposit'
  | 'debt_offset'
  | 'partial_cash_and_credit';

export interface CustomerReturnItem {
  productId: string;
  productName: string;
  sku?: string;
  unit?: string;
  quantitySold: number;
  quantityReturned: number;
  unitPrice: number;
  refundSubtotal: number;
  restockCondition: ReturnRestockCondition;
  addedBackToStock: boolean;
  stockBeforeReturn?: number;
  stockAfterReturn?: number;
}

export interface CustomerReturnRecord {
  id: string;
  returnNumber: string; // e.g. "RET-20261126-014"
  creditNoteNumber: string; // e.g. "CN-20261126-014"
  originalTransactionId: string;
  originalReceiptNumber: string;
  originalCuin?: string;
  isEtimsCreditNote?: boolean;
  creditNoteCuin?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerKraPin?: string;
  items: CustomerReturnItem[];
  totalRefundAmount: number;
  refundMode: ReturnRefundMode;
  cashRefundAmount: number; // Cash or M-Pesa paid out
  cashRefundChannel?: 'cash' | 'mpesa';
  cashRefundRef?: string;
  creditIssuedAmount: number; // Added to customer deposit wallet
  debtReducedAmount: number; // Offset against customer credit balance
  restockedTotalUnits: number;
  damagedTotalUnits: number;
  reason: string;
  notes?: string;
  processedBy: string;
  date: string; // ISO string
  updatedAt?: string;
}

export interface EtimsComplianceConfig {
  taxpayerPin: string;
  branchId: string; // KRA eTIMS bhfId e.g. "00"
  scuId: string; // Control Unit Serial Number e.g. "KRACU0300001234"
  vscuEndpointUrl: string; // Optional accredited VSCU/OSCU middleware URL
  environment: 'sandbox' | 'production';
  integrationMode: 'etims_ready_local' | 'vscu_connected';
  autoIssueEtimsOnVat: boolean;
  defaultTaxClassification: KraTaxClassification;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  totalSuppliedValue: number;
  currentBalanceDue?: number; // Outstanding credit / accounts payable owed to supplier
  currentBalance?: number; // Alias for backward compatibility
  kraPin?: string; // Tax PIN / VAT #
  paymentTerms?: string; // e.g. "Net 15 Days", "Cash on Delivery", "Net 30 Days"
  bankDetails?: string; // e.g. "Equity Bank - Acc #1234567" or "Paybill 123456 Acc: XYZ"
  categorySpecialty?: string; // e.g. "Electronics & Cables", "Apparel Wholesaler"
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  sku: string;
  imageUrl?: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  totalCost: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // e.g. "PO-2026-001"
  billNumber?: string; // Supplier invoice / purchase bill number e.g. "BILL-2026-001"
  recordType?: 'po' | 'bill';
  supplierId: string;
  supplierName: string;
  orderDate: string; // ISO string or YYYY-MM-DD
  expectedDeliveryDate: string;
  status: 'Pending' | 'Received' | 'Cancelled';
  paymentStatus?: 'Paid' | 'Partial' | 'Unpaid';
  amountPaid?: number;
  balanceDue?: number;
  paymentMethod?: string;
  paymentReference?: string;
  paymentBreakdowns?: PaymentBreakdown[];
  bankAccountId?: string;
  bankAccountName?: string;
  loggedCashOutflow?: boolean;
  items: PurchaseOrderItem[];
  totalCost: number;
  notes?: string;
  receivedAt?: string;
  receivedBy?: string;
  signatureDataUrl?: string;
  signerName?: string;
  signedAt?: string;
  createdAt: string;
  updatedAt?: string;
  storeId?: string;
}

export interface PurchaseReturnItem {
  productId: string;
  productName: string;
  sku: string;
  quantityReturned: number;
  unitCost: number;
  totalAmount: number;
}

export interface PurchaseReturnRecord {
  id: string;
  debitNoteNumber: string;
  supplierId: string;
  supplierName: string;
  linkedPoNumber?: string;
  linkedBillNumber?: string;
  date: string;
  items: PurchaseReturnItem[];
  totalReturnAmount: number;
  reason: string;
  settlementMode: 'reduce_payable' | 'cash_refund' | 'credit_note';
  notes?: string;
  recordedBy: string;
  storeId?: string;
  updatedAt?: string;
}

export interface Transaction {
  id: string;
  receiptNumber: string;
  date: string; // ISO string
  saleDate?: string; // Explicit YYYY-MM-DD local calendar date (supports accurate backdating across months)
  timestamp?: number;
  items: CartItem[];
  subtotal: number;
  discountTotal: number;
  discountAuthorizedBy?: string; // e.g. "John Doe (Admin)"
  taxTotal: number;
  grandTotal: number;
  total?: number; // Alias for backward compatibility
  totalAmount?: number;
  paymentMethod?: string; // Alias for single payment method summary
  bankAccountId?: string;
  bankAccountName?: string;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'Paid' | 'Partial' | 'Unpaid';
  payments: PaymentBreakdown[];
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  customerNotes?: string;
  billingPartyName?: string;
  customerPoNumber?: string;
  customerPoDate?: string;
  roundOffAmount?: number;
  paymentDiscount?: number;
  linkedInvoiceRef?: string;
  dueDate?: string;
  dueTime?: string;
  paymentTerms?: string;
  termsAndConditionsText?: string;
  additionalFieldsValues?: { label: string; value: string }[];
  transportationDetails?: {
    driverName?: string;
    vehicleNumber?: string;
    deliveryMode?: string;
    notes?: string;
  };
  additionalChargeLabel?: string;
  additionalChargeAmount?: number;
  showTimeOnReceipt?: boolean;
  hideInvoiceNumber?: boolean;
  customCountLabel?: string;
  cashierName: string;
  cashierId: string;
  salesRepId?: string; // Staff member who assisted / made the sale
  salesRepName?: string;
  workerId?: string;
  workerName?: string;
  soldBy?: string;
  staffId?: string;
  staffName?: string;
  staffRole?: string;
  cashierCommissionRate?: number; // e.g. 5 for 5%
  cashierCommissionAmount?: number; // e.g. grandTotal * 0.05
  commissionModelApplied?: string; // e.g. "5% Standard", "Tier 2 (7.5%)", "Fixed KSh 50/sale", "15% Margin Share"
  storeId?: string;
  storeName?: string;
  sourceType?: 'POS' | 'Online Store';
  notes?: string;
  cuin?: string;
  cusn?: string;
  isEtimsRequested?: boolean; // Customer requested official KRA e-TIMS invoice with CUIN/QR
  customerKraPin?: string; // Optional buyer KRA PIN
  taxBreakdown?: {
    vat16Total: number;
    zeroRatedTotal: number;
    exemptTotal: number;
    totTotal: number;
  };
  returnedAmount?: number;
  returnStatus?: 'None' | 'Partial Return' | 'Full Return';
  depositAppliedAmount?: number;
  creditNoteRef?: string;
  etimsComplianceMode?: 'etims_ready' | 'vscu_certified';
  createdAt?: string;
  editedAt?: string;
  updatedAt?: string;
  syncedAt?: string;
}

export interface StaffCommissionPayout {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD or date label
  period?: 'daily' | 'weekly' | 'monthly' | 'custom';
  startDate?: string;
  endDate?: string;
  totalSalesAmount: number;
  salesCount: number;
  commissionRate: number; // e.g. 5% or effective % rate
  commissionEarned: number;
  loanDeduction?: number; // Automatic loan repayment deduction
  deductedLoanId?: string;
  paidAmount: number; // Net paid amount
  status: 'Paid' | 'Pending';
  paidAt?: string;
  paidBy?: string;
  paymentMethod?: PaymentMethod | 'salary_addition';
  referenceNo?: string;
  notes?: string;
}

export interface WorkerSalaryPayout {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  payType: PayType;
  payCycle: PayCycle;
  payPeriodLabel: string;
  startDate: string;
  endDate: string;
  baseRate: number;
  unitsWorked: number;
  basePayEarned: number;
  allowances: number;
  overtimeOrBonus: number;
  grossPay: number;
  loanDeduction: number;
  deductedLoanId?: string;
  otherDeductions: number;
  otherDeductionReason?: string;
  netPayPaid: number;
  paymentMethod: PaymentMethod;
  referenceNo?: string;
  notes?: string;
  paidBy: string;
  paidAt: string;
  status: 'Paid';
}

export interface WorkerLoanRepayment {
  id: string;
  loanId: string;
  amount: number;
  date: string; // YYYY-MM-DD or ISO
  paymentMethod: PaymentMethod | 'salary_deduction';
  referenceNo?: string; // M-Pesa Code, Cheque #, Salary Slip Ref, etc.
  recordedBy: string;
  notes?: string;
}

export interface WorkerLoan {
  id: string;
  loanNumber: string; // e.g. "WLN-2026-001"
  workerId: string;
  workerName: string;
  role: Role;
  principalAmount: number;
  totalRepaid: number;
  balanceDue: number; // principalAmount - totalRepaid
  issueDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  disbursementMethod: PaymentMethod;
  disbursementRef?: string;
  purpose: string; // e.g. "Salary Advance / Emergency", "Rent Advance", "Medical Support", "School Fees"
  status: 'Active' | 'Fully Repaid' | 'Overdue' | 'Written Off';
  approvedBy: string;
  repayments: WorkerLoanRepayment[];
  notes?: string;
}

export type RecurringFrequency = 'One-Time' | 'Daily' | 'Monthly' | 'Yearly';

export type DefaultExpenseCategory =
  | 'Rent'
  | 'Utilities'
  | 'Salaries'
  | 'Transport'
  | 'Restock'
  | 'Maintenance'
  | 'Miscellaneous';

export type ExpenseCategory = string;

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  bankAccountId?: string;
  bankAccountName?: string;
  recordedBy: string;
  recordedById?: string;
  createdById?: string;
  recordedByEmail?: string;
  receiptNo?: string;
  recurringType?: RecurringFrequency;
  nextDueDate?: string;
  isRecurring?: boolean;
  status?: 'Paid' | 'Due' | 'Overdue';
  updatedAt?: string;
  workerId?: string;
  workerName?: string;
  entryType?: 'daily_wage' | 'salary_payout' | 'commission_payout' | 'general_expense';
  storeId?: string;
}

export interface RestockRecord {
  id: string;
  productId: string;
  productName: string;
  quantityAdded: number;
  unitCost: number;
  totalCost: number;
  supplierName: string;
  supplierId?: string;
  date: string; // ISO string or YYYY-MM-DD
  receivedBy: string;
  batchNo?: string;
  notes?: string;
  movementType?: 'IN';
  receiptRef?: string;
  previousStock?: number;
  newStock?: number;
  previousUnitCost?: number;
  costUpdateMode?: 'keep' | 'replace' | 'weighted';
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  role: Role;
  date: string; // YYYY-MM-DD
  clockInTime: string; // HH:mm
  clockOutTime?: string; // HH:mm
  status: 'Present' | 'Late' | 'Half-Day' | 'Absent' | 'On Leave';
  workHours?: number;
  notes?: string;
}

export interface StockCountItem {
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  category: string;
  systemQuantity: number;
  physicalQuantity: number;
  variance: number; // physical - system
  varianceCost: number; // variance * costPrice
  unit: string;
}

export interface StockCountAudit {
  id: string;
  auditDate: string;
  auditedBy: string;
  items: StockCountItem[];
  totalVarianceCount: number;
  totalVarianceCost: number;
  status: 'Completed' | 'Pending Adjustment';
  notes: string;
  source?: 'manual' | 'csv_import' | 'scanner';
  updatedAt?: string;
}

export interface StockAuditLog {
  id: string;
  storeId?: string;
  productId: string;
  sku: string;
  itemName: string;
  deltaQty: number;
  beforeQty: number;
  afterQty: number;
  note: string;
  actorId: string;
  actorName: string;
  role: string;
  usedOwnerPin: boolean;
  deviceId: string;
  createdAt: string; // ISO string for offline queue safety
}

export type StockLogAction = 'Stock Count' | 'Quick Restock' | 'Return' | 'Adjustment';

export interface StockLogEntry {
  id: string;
  storeId?: string;
  timestamp: string; // ISO string date & time for offline queue safety
  workerId: string;
  workerName: string;
  itemId: string;
  itemName: string;
  action: StockLogAction;
  previousQty: number;
  newQty: number;
  difference: number;
  note: string;
}

export type BadStockReason =
  | 'Damaged'
  | 'Expired'
  | 'Defective'
  | 'Lost / Shrinkage'
  | 'Broken in Transit'
  | 'Other';

export interface BadStockRecord {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  category?: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCostLoss: number;
  reason: BadStockReason | string;
  notes?: string;
  recordedBy: string;
  date: string; // ISO string
  storeId?: string;
  updatedAt?: string;
}

export type CashTransactionType = 'CASH_IN' | 'CASH_OUT';

export type CashInCategory =
  | 'Bank Loan'
  | 'Chama / Merry-Go-Round Payout'
  | 'SACCO / Microfinance Loan'
  | 'Mobile / Digital Loan'
  | 'Owner Capital / Equity'
  | 'Bank Withdrawal to Vault'
  | 'Customer Debt Payment'
  | 'Customer Deposit'
  | 'Asset Sale'
  | 'Refund Received'
  | 'Supplier Purchase Return Refund'
  | 'Cash Drawer Adjustment (Add)'
  | 'Other Cash In';

export type CashOutCategory =
  | 'Bank / SACCO Loan Repayment'
  | 'Bank Loan Repayment'
  | 'Chama Contribution / Table Banking'
  | 'Mobile Loan Repayment'
  | 'Bank Deposit (Vault to Bank)'
  | 'Transfer to M-Pesa Account'
  | 'Supplier Cash Payment'
  | 'Customer Return Refund'
  | 'Petty Cash Payout'
  | 'Owner Drawings / Dividends'
  | 'Tax & County License Payment'
  | 'Tax Payment'
  | 'Equipment & Asset Purchase'
  | 'Cash Drawer Adjustment (Reduce)'
  | 'Other Cash Out';

export type FacilityType =
  | 'Bank Loan'
  | 'Chama / Merry-Go-Round'
  | 'SACCO Loan'
  | 'Mobile / Merchant Float'
  | 'Table Banking'
  | 'Other Financing';

export interface FacilityRepayment {
  id: string;
  facilityId: string;
  amount: number;
  date: string; // ISO string
  paymentMethod: 'cash' | 'mpesa' | 'bank_transfer' | 'cheque';
  referenceNo: string;
  recordedBy: string;
  notes?: string;
}

export interface FinancingFacility {
  id: string;
  facilityNumber: string; // e.g. "FAC-KCB-001", "CHAMA-USH-01"
  name: string; // e.g. "KCB SME Business Expansion Loan", "Ushirika Chama Table Loan"
  facilityType: FacilityType;
  lenderOrGroupName: string; // e.g. "KCB Bank Kenya Ltd", "Ushirika Women Chama Group", "Stima SACCO"
  contactPerson?: string;
  contactPhone?: string;
  principalAmount: number; // Disbursed principal
  interestRatePercentage?: number; // e.g. 12% APR or 5% flat
  totalRepayableAmount: number; // Principal + total interest
  totalRepaid: number;
  balanceRemaining: number; // totalRepayableAmount - totalRepaid
  disbursementDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  installmentAmount?: number; // e.g. Monthly installment amount
  repaymentFrequency?: 'Monthly' | 'Weekly' | 'Bi-Weekly' | 'Daily' | 'Lump Sum';
  disbursementMethod: 'bank_transfer' | 'mpesa' | 'cash' | 'cheque';
  disbursementRef: string;
  status: 'Active' | 'Fully Cleared' | 'Overdue' | 'Defaulted';
  repayments?: FacilityRepayment[];
  purpose: string;
  notes?: string;
}

export interface CashTransaction {
  id: string;
  type: CashTransactionType;
  category: CashInCategory | CashOutCategory;
  amount: number;
  date: string; // ISO String or YYYY-MM-DD
  sourceDestination: string; // e.g. "KCB Bank Kenya Ltd", "Ushirika Chama", "Equity Bank Vault", "Main Cash Register"
  referenceNo: string; // e.g. "LOAN-KCB-2026-001", "CHAMA-PAY-7749", "SLIP-EQB-77491"
  paymentMethod: 'cash' | 'mpesa' | 'bank_transfer' | 'cheque';
  description: string;
  recordedBy: string;
  status: 'Completed' | 'Pending Verification';
  facilityId?: string; // Optional link to FinancingFacility
  notes?: string;
  entryKind?: 'standard' | 'bank_transfer' | 'cash_adjustment' | 'bank_direct';
  transferDirection?: 'cash_to_bank' | 'bank_to_cash';
  transferTargetChannel?: 'bank_transfer' | 'mpesa';
  destinationAccount?: string;
  bankAccountId?: string;
  bankAccountName?: string;
  storeId?: string;
  updatedAt?: string;
}

export interface BankAccount {
  id: string;
  name: string;
  accountNumber?: string;
  accountType?: 'Bank' | 'M-Pesa Paybill / Till' | 'SACCO';
  openingBalance: number;
  openingDate: string; // YYYY-MM-DD
  notes?: string;
  storeId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StoreLocation {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  landmarkNote?: string;
  phone: string;
  whatsappPhone?: string;
  isMainBranch?: boolean;
  isOnlineStorefront?: boolean;
  active: boolean;
  managerName?: string;
}

export interface StoreLocationPin {
  address: string;
  city: string;
  country: string;
  landmarkNote?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  updatedAt?: string;
}

export interface StoreOnlineStoreSettings {
  enabled: boolean;
  storefrontName?: string;
  tagline?: string;
  whatsappPhone?: string;
  enableDelivery: boolean;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  enableStorePickup: boolean;
  acceptMpesa: boolean;
  acceptCard: boolean;
  acceptCashOnDelivery: boolean;
  updatedAt?: string;
}

export interface StoreNotificationPreferences {
  lowStockThreshold: number;
  enableRestockAlerts: boolean;
  alertOnSaleEditDelete: boolean;
  alertOnAnySale: boolean;
  enable9PmDailySummary: boolean;
  updatedAt?: string;
}

export interface OfferDeal {
  id: string;
  code: string; // e.g., "WELCOME10", "WEEKEND20"
  title: string;
  description: string;
  discountType: 'percentage' | 'fixed' | 'bogo';
  discountValue: number; // e.g. 20 for 20% or 500 for KSh 500
  minOrderAmount?: number;
  applicableCategory?: string;
  bannerTag?: string; // e.g. "🔥 Hot Offer", "⚡ Flash Sale"
  validUntil?: string; // YYYY-MM-DD
  active: boolean;
  storeId?: string; // 'all' or specific store ID
  updatedAt?: string;
}

export interface OnlineOrder {
  id: string;
  orderNumber: string; // e.g., "ORD-1002"
  storeId: string;
  storeName: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryAddress: string;
  deliveryType: 'Delivery' | 'Store Pickup';
  items: CartItem[];
  subtotal: number;
  promoCodeApplied?: string;
  discountAmount: number;
  deliveryFee: number;
  grandTotal: number;
  paymentMethod: 'mpesa' | 'card' | 'cash_on_delivery';
  paymentStatus: 'Paid' | 'Pending Payment';
  orderStatus: 'Pending' | 'Confirmed' | 'Preparing' | 'Out for Delivery / Ready' | 'Completed' | 'Cancelled';
  createdAt: string;
  notes?: string;
}

export interface StockTransferRecord {
  id: string;
  transferNumber: string; // e.g. "TRF-2026-001"
  sourceStoreId: string;
  sourceStoreName: string;
  targetStoreId: string;
  targetStoreName: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  status: 'Completed' | 'In Transit' | 'Cancelled';
  createdAt: string;
  transferredBy: string;
  notes?: string;
}

export interface BarcodeScanLog {
  id: string;
  barcode: string;
  productId?: string;
  productName: string;
  category?: string;
  subcategory?: string;
  sku?: string;
  sellingPrice?: number;
  costPrice?: number;
  stockQuantity?: number;
  imageUrl?: string;
  scannedAt: string; // ISO timestamp string e.g. 2026-09-12T06:15:00.000Z
  userId: string;
  userName: string;
  userRole?: string;
  scanLocation: 'inventory' | 'pos' | 'stocktake' | 'quick_scan';
  deviceType?: 'camera' | 'barcode_gun' | 'manual';
  actionTaken?: 'view_details' | 'added_to_cart' | 'stock_audit' | 'price_check' | 'catalog_search' | 'lookup_failed';
  notes?: string;
}

export type SensitiveActionType =
  | 'DELETE_EXPENSE'
  | 'MODIFY_INVENTORY'
  | 'DELETE_PRODUCT'
  | 'ADJUST_STOCK'
  | 'ADD_RESTOCK'
  | 'CLEAR_EXPENSES'
  | 'CLEAR_TRANSACTIONS'
  | 'RESET_SYSTEM_DATA'
  | 'DELETE_CUSTOMER'
  | 'DELETE_SUPPLIER'
  | 'OVERRIDE_DISCOUNT'
  | 'CUSTOMER_RETURN';

export type SensitiveActionCategory = 'expenses' | 'inventory' | 'stock' | 'sales' | 'security' | 'contacts';

export interface SensitiveActionLog {
  id: string;
  timestamp: string; // ISO timestamp
  actionType: SensitiveActionType;
  actionTitle: string; // e.g. "Delete Expense: Utilities (KSh 3,500)"
  category: SensitiveActionCategory;

  // Worker attribution
  userId: string;
  userName: string;
  userEmail: string;

  // Specific role authorization used (e.g. which role was invoked if user has multiple roles)
  authorizingRole: Role;
  assignedRolesSnapshot: Role[]; // All roles the user held at that moment

  // Permission key that authorized this action
  requiredPermissionKey?: keyof WorkerPermissions;

  // Target information
  targetId?: string;
  targetName?: string;

  // Contextual changes & metadata
  details: {
    summary: string;
    before?: Record<string, any>;
    after?: Record<string, any>;
    diff?: Record<string, { old: any; new: any }>;
    metadata?: Record<string, any>;
  };

  // Optional reason/justification entered by worker during authorization
  reason?: string;
  severity: 'critical' | 'high' | 'medium';
}

export type SubscriptionPlanType = 'trial' | 'monthly' | 'quarterly' | 'biannual' | 'annual';
export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';

export interface DigitalBusinessCard {
  ownerName: string;
  roleTitle?: string;
  tagline?: string;
  photoDataUrl?: string;
  shopName: string;
  phone: string;
  whatsapp?: string;
  email: string;
  referralLink: string;
  accentColor?: 'sky' | 'emerald' | 'amber' | 'indigo';
  updatedAt?: string;
}

export type BusinessTypeId =
  | 'boutique'
  | 'salon'
  | 'hardware'
  | 'hospitality'
  | 'general'
  | 'electronics'
  | 'pharmacy'
  | 'multi_department';

export interface ShopFeaturesConfig {
  // Tax & Fiscal
  enableTax: boolean;
  taxRatePercent: number;
  taxPricingMode: 'inclusive' | 'exclusive';

  // Catalog & Pricing Modules
  enableWholesalePricing: boolean;
  enableExpiryManagement: boolean;
  enableProductImages: boolean;
  enableBarcodeScanner: boolean;

  // Receipts & Shop Logo
  enableReceiptAndPrinter: boolean;
  receiptShopLogoUrl?: string;

  // Pricing & Discount Guards
  allowSellBelowBuyingPrice: boolean;
  enableAutoMarkupPercent: boolean;
  autoMarkupPercent: number;
  enableDiscounts: boolean;

  // Security & Cart Cache
  enableInactivityLock: boolean;
  enableCartDraftCache: boolean;

  // Advanced Stock & AI Tools
  enableAdvancedInventoryAiTools: boolean;

  updatedAt?: string;
}

export interface StoreSettingsData {
  storeName?: string;
  phone?: string;
  whatsappPhone?: string;
  paybillTillNumber?: string;
  tillNumber?: string;
  mpesaTill?: string;
  kraPin?: string;
  receiptLogoUrl?: string;
  branchLocation?: string;
  location?: string;
  address?: string;
  city?: string;
  country?: string;
  landmarkNote?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  notificationPreferences?: StoreNotificationPreferences;
  backupEmail?: string;
  emailAutoBackupEnabled?: boolean;
  backupScheduleTime?: string;
  onlineStoreSettings?: StoreOnlineStoreSettings;
  features?: ShopFeaturesConfig;
  isSupplier?: boolean;
  supplierOrderingEnabled?: boolean;
  supplierMinOrderAmount?: number;
  supplierOrderNote?: string;
  updatedAt?: string;
}

export interface StoreSubscriptionProfile {
  id: string; // 'rofani-pos' for owner or Firebase Auth UID for merchants
  ownerUid: string;
  ownerId?: string;
  ownerEmail: string;
  storeName: string;
  branchName?: string;
  businessType?: BusinessTypeId;
  businessTypes?: BusinessTypeId[];
  customBusinessLines?: string[];
  businessLines?: string[];
  settings?: {
    language?: string;
    currency?: string;
    expenseCategories?: string[];
  };
  features?: ShopFeaturesConfig;
  phone: string;
  kraPin?: string;
  mpesaShortcode?: string;
  tillNumber?: string;
  mpesaTill?: string;
  mpesaShortcodeType?: 'till' | 'paybill';
  mpesaStoreNumber?: string;
  planType: SubscriptionPlanType;
  subscriptionStatus: SubscriptionStatus;
  expiresAt: string; // ISO timestamp
  expiryDate?: string; // ISO timestamp alias kept in sync with expiresAt
  lastPaymentRef?: string;
  lastPaymentAmount?: number;
  lastPaymentAt?: string;
  lastPaymentPhone?: string;
  lastPaymentMethod?: 'stk_push' | 'manual_receipt' | 'admin_override' | 'free_trial';
  referralCode?: string;
  referredBy?: string; // Referrer storeId
  referredByCode?: string;
  referredByStoreName?: string;
  referralCount?: number;
  trialDaysGranted?: number;
  lastReferralBonusAt?: string;
  lastReferralRewardStoreName?: string;
  taxMode?: 'none' | 'tot' | 'vat';
  transactionWiseTax?: boolean;
  skipLegacySeed?: boolean;
  preferredLabelSizeId?: string;
  businessCard?: DigitalBusinessCard;
  backupEmail?: string;
  backupEmailConfirmed?: boolean;
  emailAutoBackupEnabled?: boolean;
  backupScheduleTime?: string;
  lastAutoBackupDate?: string;
  dismissedBackupBannerDate?: string;
  cashBalanceSummary?: {
    balance: number;
    asOfTimestamp: number;
    updatedAt: string;
  };
  isMultiBranch?: boolean;
  businessGroupId?: string;
  businessGroupName?: string;
  parentStoreId?: string;
  isBranchStore?: boolean;
  isPrimaryBranch?: boolean;
  maxAllowedBranches?: number;
  licensePendingActivation?: boolean;
  branchCode?: string;
  branchCity?: string;
  branchAddress?: string;
  location?: string;
  address?: string;
  branchManagerName?: string;
  locationPin?: StoreLocationPin;
  isSupplier?: boolean;
  supplierOrderingEnabled?: boolean;
  supplierMinOrderAmount?: number;
  supplierOrderNote?: string;
  onlineStoreSettings?: StoreOnlineStoreSettings;
  notificationPreferences?: StoreNotificationPreferences;
  storeSettings?: StoreSettingsData;
  masterPin?: string;
  masterPinUpdatedAt?: string;
  workers?: User[];
  workersUpdatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralCodeLookup {
  code: string;
  storeId: string;
  storeName: string;
  ownerUid: string;
  createdAt: string;
}

export interface ReferralRewardClaim {
  id: string; // equals referredStoreId for one-time idempotency
  referrerStoreId: string;
  referredStoreId: string;
  referredStoreName: string;
  referralCode: string;
  bonusDays: number;
  applied: boolean;
  appliedAt?: string;
  awardedAt: string;
}

export interface SubscriptionPaymentRecord {
  id: string;
  storeId: string;
  planType: 'monthly' | 'quarterly' | 'biannual' | 'annual';
  amount: number;
  phoneNumber: string;
  mpesaReceiptNumber: string;
  paymentMethod: 'stk_push' | 'manual_receipt' | 'admin_override';
  status: 'Verified' | 'Completed';
  paidAt: string;
  expiresAtAfter: string;
  recordedByEmail?: string;
}

export type FeatureRequestCategory =
  | 'POS & Checkout'
  | 'M-Pesa & Payments'
  | 'Inventory & Stock'
  | 'Reports & Tax'
  | 'Multi-Shop & Staff'
  | 'Custom Integration'
  | 'Other';

export type FeatureRequestPriority =
  | 'Nice to Have'
  | 'Important for My Shop'
  | 'Urgent Custom Build';

export type FeatureRequestStatus =
  | 'Pending'
  | 'Planned'
  | 'In Progress'
  | 'Completed'
  | 'Declined';

export interface FeatureRequest {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  storeId: string;
  storeName: string;
  subject: string;
  category: FeatureRequestCategory;
  priority: FeatureRequestPriority;
  description: string;
  contactPhone?: string;
  contactName?: string;
  status: FeatureRequestStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  pendingCloudSync?: boolean;
}

export type RecycleBinRecordType = 'product' | 'transaction' | 'expense';

export interface RecycleBinEntry {
  id: string;
  recordType: RecycleBinRecordType;
  recordId: string;
  title: string;
  subtitle?: string;
  amount?: number;
  deletedAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp (+30 days)
  deletedBy: string;
  storeId?: string;
  payload: any;
  updatedAt?: string;
}

export interface ClosedFinancialYear {
  id: string;
  label: string; // e.g. "FY 2026" or "2026-01-01 to 2026-12-31"
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  closedAt: string; // ISO timestamp
  closedBy: string;
  storeId?: string;
  totalRevenue: number;
  totalCogs: number;
  totalExpenses: number;
  netProfit: number;
  closingStockValue: number;
  closingStockUnits: number;
  closingCashInHand: number;
  closingBankBalance: number;
  closingCustomerReceivables: number;
  closingSupplierPayables: number;
  productsCount: number;
  salesCount: number;
  carryForwardApplied: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface StoreDocumentDraft {
  id: string;
  docType: 'quotation' | 'delivery_note';
  docNumber: string;
  date: string;
  validUntil?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  deliveryAddress?: string;
  items: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    unit?: string;
  }>;
  subtotal: number;
  notes?: string;
  createdBy: string;
  createdAt: string;
}
