import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Transaction, Product, Customer, Supplier, Expense, StaffCommissionPayout, WorkerSalaryPayout, User, RestockRecord, CustomerReturnRecord } from '../types';
import {
  ROFANI_MASTER_KRA_PIN,
  SUPPORT_PHONE_PRIMARY,
  SUPPORT_PHONE_SECONDARY,
  SUPPORT_EMAIL,
  resolveActiveStoreKraPin,
} from './supportConfig';
import { formatMoney, getActiveCurrencySymbol } from './currency';
import { formatTransactionDateDisplay } from './dateHelpers';
import { getDueDateStatus } from './creditDueDate';
import { resolveSellerNameFromFields } from './seller';

/**
 * Common Header styling for reports
 */
const addReportHeader = (doc: jsPDF, title: string, subtitle: string, storeName?: string) => {
  doc.setFillColor(15, 23, 42); // Dark slate header
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text((storeName || 'Rofani POS').toUpperCase(), 14, 12);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(title, 14, 20);

  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${new Date().toLocaleString()} | ${subtitle}`, 200, 20, { align: 'right' });

  doc.setTextColor(15, 23, 42);
};

/**
 * 1. Export Sales Report PDF
 */
export const exportSalesReportPDF = (
  transactions: Transaction[],
  dateRangeStr: string,
  options?: { enableTax?: boolean; taxRatePercent?: number }
) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'SALES TRANSACTION REPORT', dateRangeStr);

  let totalRevenue = 0;
  let totalPaid = 0;
  let totalDue = 0;

  const tableData = transactions.map((tx) => {
    totalRevenue += tx.grandTotal;
    totalPaid += tx.amountPaid;
    totalDue += tx.balanceDue;

    const pm = tx.payments.map((p) => `${p.method.toUpperCase()} (${formatMoney(p.amount)})`).join(', ');

    return [
      tx.receiptNumber,
      formatTransactionDateDisplay(tx, false),
      tx.customerName || 'Walk-in',
      resolveSellerNameFromFields(tx, 'Store Account'),
      tx.items.length.toString(),
      formatMoney(tx.grandTotal, { showDecimals: true }),
      formatMoney(tx.amountPaid, { showDecimals: true }),
      tx.balanceDue > 0 ? formatMoney(tx.balanceDue, { showDecimals: true }) : formatMoney(0, { showDecimals: true }),
      tx.paymentStatus,
      pm || 'N/A'
    ];
  });

  autoTable(doc, {
    startY: 34,
    head: [['Receipt #', 'Date', 'Customer', 'Sold By', 'Items', 'Total', 'Paid', 'Due', 'Status', 'Payment Modes']],
    body: tableData,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 7.5, cellPadding: 2.5 },
  });

  // Summary box
  const showTax = options?.enableTax !== false;
  const taxRate = Number(options?.taxRatePercent) > 0 ? Number(options?.taxRatePercent) : 1.5;
  const kraTaxTotal = showTax ? totalRevenue * (taxRate / 100) : 0;
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, finalY, 182, showTax ? 30 : 24, 3, 3, 'F');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Transactions: ${transactions.length}`, 20, finalY + 8);
  doc.text(`Total Gross Sales: ${formatMoney(totalRevenue, { showDecimals: true })}`, 20, finalY + 16);
  if (showTax) {
    doc.setTextColor(217, 119, 6); // Amber tax color
    doc.text(`Estimated Tax (${taxRate}%): ${formatMoney(kraTaxTotal, { showDecimals: true })}`, 20, finalY + 24);
  }

  doc.setTextColor(15, 23, 42);
  doc.text(`Total Collected: ${formatMoney(totalPaid, { showDecimals: true })}`, 105, finalY + 8);
  doc.setTextColor(220, 38, 38);
  doc.text(`Total Credit / Balance Due: ${formatMoney(totalDue, { showDecimals: true })}`, 105, finalY + 16);

  doc.save(`Sales_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 2. Export Profit & Loss Financial Report PDF
 */
export const exportProfitReportPDF = (
  transactions: Transaction[],
  expenses: Expense[],
  periodLabel: string,
  options?: { enableTax?: boolean; taxRatePercent?: number }
) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'PROFIT & LOSS STATEMENT', periodLabel);

  let grossSales = 0;
  let cogs = 0; // Cost of Goods Sold

  transactions.forEach((tx) => {
    grossSales += tx.grandTotal;
    tx.items.forEach((it) => {
      cogs += (it.product.costPrice || 0) * it.quantity;
    });
  });

  const grossProfit = grossSales - cogs;
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const showTax = options?.enableTax !== false;
  const taxRate = Number(options?.taxRatePercent) > 0 ? Number(options?.taxRatePercent) : 1.5;
  const kraTax = showTax ? grossSales * (taxRate / 100) : 0;
  const netProfit = grossProfit - totalExpenses - kraTax;

  const financialSummary = [
    ['Gross Sales Revenue', formatMoney(grossSales, { showDecimals: true })],
    ['Less: Cost of Goods Sold (COGS)', `-${formatMoney(cogs, { showDecimals: true })}`],
    ['Gross Operating Profit', formatMoney(grossProfit, { showDecimals: true })],
    ['Less: Operating Expenses', `-${formatMoney(totalExpenses, { showDecimals: true })}`],
    ...(showTax
      ? [[`Less: Estimated Tax (${taxRate}%)`, `-${formatMoney(kraTax, { showDecimals: true })}`]]
      : []),
    [showTax ? 'NET PROFIT AFTER TAX' : 'NET PROFIT', formatMoney(netProfit, { showDecimals: true })]
  ];

  autoTable(doc, {
    startY: 35,
    head: [['Financial Metric', `Amount (${getActiveCurrencySymbol()})`]],
    body: financialSummary,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    styles: { fontSize: 10, cellPadding: 5 },
  });

  // Expense details breakdown
  let currentY = (doc as any).lastAutoTable.finalY + 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Expense Breakdown', 14, currentY);

  const expenseRows = expenses.map((exp) => [
    exp.date,
    exp.category,
    exp.description,
    (exp.paymentMethod || 'cash').toUpperCase(),
    formatMoney(exp.amount, { showDecimals: true })
  ]);

  autoTable(doc, {
    startY: currentY + 5,
    head: [['Date', 'Category', 'Description', 'Method', 'Amount']],
    body: expenseRows,
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255] },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  doc.save(`Profit_Loss_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 3. Export Item Comparison & Movement Report (Fast vs Slow Moving Items)
 */
export const exportItemMovementPDF = (products: Product[], transactions: Transaction[]) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'ITEM MOVEMENT & VELOCITY ANALYSIS', 'Fast vs Low Moving Inventory Report');

  // Map product sales
  const productSalesMap: Record<string, { qtySold: number; totalRevenue: number }> = {};
  transactions.forEach((tx) => {
    tx.items.forEach((it) => {
      if (!productSalesMap[it.product.id]) {
        productSalesMap[it.product.id] = { qtySold: 0, totalRevenue: 0 };
      }
      productSalesMap[it.product.id].qtySold += it.quantity;
      productSalesMap[it.product.id].totalRevenue += it.total;
    });
  });

  const analyzedProducts = products.map((p) => {
    const stats = productSalesMap[p.id] || { qtySold: 0, totalRevenue: 0 };
    return {
      ...p,
      qtySold: stats.qtySold,
      totalRevenue: stats.totalRevenue,
      velocity: stats.qtySold >= 5 ? 'Fast Moving' : stats.qtySold >= 1 ? 'Moderate' : 'Low / Slow Moving'
    };
  });

  // Sort by Qty Sold descending
  analyzedProducts.sort((a, b) => b.qtySold - a.qtySold);

  const tableData = analyzedProducts.map((p) => [
    p.name,
    p.category,
    p.sizeCapacity || '-',
    p.stockQuantity.toString(),
    p.qtySold.toString(),
    formatMoney(p.totalRevenue, { showDecimals: true }),
    p.velocity
  ]);

  autoTable(doc, {
    startY: 35,
    head: [['Product Name', 'Category', 'Size/Capacity', 'Current Stock', 'Qty Sold', 'Revenue', 'Velocity Status']],
    body: tableData,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const val = data.cell.raw;
        if (val === 'Fast Moving') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Low / Slow Moving') {
          data.cell.styles.textColor = [220, 38, 38];
        }
      }
    }
  });

  doc.save(`Item_Movement_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 4. Export Customer Ledger PDF
 */
export const exportCustomerReportPDF = (customers: Customer[]) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'CUSTOMER LEDGER & CREDIT REPORT', 'Customer Balances & Lifetime Sales');

  const rows = customers.map((c) => [
    c.name,
    c.phone,
    c.email || 'N/A',
    formatMoney(c.totalPurchases, { showDecimals: true }),
    formatMoney(c.currentBalanceDue, { showDecimals: true }),
    c.currentBalanceDue > 0 ? 'CREDIT OUTSTANDING' : 'CLEAR'
  ]);

  autoTable(doc, {
    startY: 35,
    head: [['Customer Name', 'Phone', 'Email', 'Lifetime Purchases', 'Balance Due', 'Status']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  doc.save(`Customer_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 5. Export Supplier Report PDF
 */
export const exportSupplierReportPDF = (suppliers: Supplier[]) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'SUPPLIER DIRECTORY & RESTOCK EXPENDITURE', 'Suppliers List');

  const rows = suppliers.map((s) => [
    s.name,
    s.contactPerson,
    s.phone,
    s.email,
    s.address,
    formatMoney(s.totalSuppliedValue, { showDecimals: true })
  ]);

  autoTable(doc, {
    startY: 35,
    head: [['Supplier', 'Contact Person', 'Phone', 'Email', 'Address', 'Total Restock Value']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  doc.save(`Supplier_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 6. Export Monthly KRA Turnover Tax (TOT) Report PDF
 */
export const exportKRATaxReportPDF = (
  transactions: Transaction[],
  monthLabel: string,
  options?: {
    totRate?: number;
    kraPin?: string;
    prnNumber?: string;
    storeName?: string;
  }
) => {
  const doc = new jsPDF();
  const rate = options?.totRate ?? 1.5;
  const pin = options?.kraPin || 'Not Provided';
  const storeName = options?.storeName || 'Rofani POS';
  const prn = options?.prnNumber;

  addReportHeader(doc, 'KENYA REVENUE AUTHORITY (KRA) TURNOVER TAX RETURN', `Tax Filing Period: ${monthLabel}`);

  const totalSales = transactions.reduce((sum, tx) => sum + tx.grandTotal, 0);
  const totalTaxPayable = totalSales * (rate / 100);

  const summaryData = [
    ['Taxpayer Business Name', storeName],
    ['Taxpayer KRA PIN', pin],
    ['Tax Type', 'Turnover Tax (TOT) - Section 12D Income Tax Act'],
    ['Applicable Tax Rate', `${rate}% on Gross Sales Turnover`],
    ['Tax Return Period', monthLabel],
    ['Filing & Payment Due Date', `20th of the subsequent month via KRA iTax`],
    ['Total Gross Sales Turnover', formatMoney(totalSales, { showDecimals: true })],
    ['Net KRA Tax Payable', formatMoney(totalTaxPayable, { showDecimals: true })],
    ['KRA e-Slip / PRN Status', prn ? `PAID / PRN: ${prn}` : 'PENDING PAYMENT REGISTRATION']
  ];

  autoTable(doc, {
    startY: 35,
    head: [['KRA Turnover Tax Metric', 'Official Filing Value']],
    body: summaryData,
    theme: 'grid',
    headStyles: { fillColor: [180, 83, 9], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { fontStyle: 'bold', halign: 'right' } },
    styles: { fontSize: 9.5, cellPadding: 3.5 }
  });

  const txRows = transactions.map((tx) => [
    tx.receiptNumber,
    formatTransactionDateDisplay(tx, false),
    tx.customerName || 'Walk-in',
    tx.isEtimsRequested ? 'e-TIMS Issued' : 'Standard Slip',
    formatMoney(tx.grandTotal, { showDecimals: true }),
    formatMoney(tx.grandTotal * (rate / 100), { showDecimals: true })
  ]);

  let nextY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Itemized Transaction Sales & Tax Schedule (All Gross Sales)', 14, nextY);

  autoTable(doc, {
    startY: nextY + 4,
    head: [['Receipt #', 'Date', 'Customer', 'Invoice Type', `Gross Sales (${getActiveCurrencySymbol()})`, `TOT Tax (${rate}%)`]],
    body: txRows.length > 0 ? txRows : [['-', '-', 'No transactions recorded in this tax period', '-', '0.00', '0.00']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    styles: { fontSize: 8, cellPadding: 2.5 }
  });

  doc.save(`KRA_Turnover_Tax_Return_${monthLabel.replace(/\s+/g, '_')}.pdf`);
};

/**
 * 7. Export Sales Receipt PDF
 */
export const exportReceiptPDF = (
  tx: Transaction,
  options?: {
    storeName?: string;
    storeKraPin?: string;
    shopLogoUrl?: string;
    enableTax?: boolean;
    taxRatePercent?: number;
    taxPricingMode?: 'inclusive' | 'exclusive';
  }
) => {
  const showInvoiceNumber = !tx.hideInvoiceNumber;
  const showTime = tx.showTimeOnReceipt !== false;
  const formattedDate = formatTransactionDateDisplay(tx, showTime);
  const showTax = options?.enableTax === true || Boolean(tx.isEtimsRequested) || (tx.taxTotal || 0) > 0;
  const resolvedKraPin = showTax ? resolveActiveStoreKraPin(options?.storeKraPin) : '';
  const hasLogo = Boolean(options?.shopLogoUrl && options.shopLogoUrl.startsWith('data:image/'));

  const extraLines =
    (hasLogo ? 4 : 0) +
    (tx.billingPartyName ? 1 : 0) +
    (tx.customerPoNumber ? 1 : 0) +
    ((tx.additionalChargeAmount || 0) > 0 ? 1 : 0) +
    (tx.roundOffAmount ? 1 : 0) +
    (tx.dueDate ? 1 : 0) +
    (tx.isEtimsRequested ? 4 : 1);

  const doc = new jsPDF({
    unit: 'mm',
    format: [80, 175 + tx.items.length * 10 + extraLines * 5] // Thermal receipt style dimensions (80mm width)
  });

  let titleY = 10;
  if (hasLogo && options?.shopLogoUrl) {
    try {
      const imgType = options.shopLogoUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(options.shopLogoUrl, imgType, 31, 4, 18, 12);
      titleY = 20;
    } catch {
      titleY = 10;
    }
  }

  const receiptTitle = (options?.storeName || 'Rofani POS').toUpperCase();
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(receiptTitle, 40, titleY, { align: 'center' });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Official Customer Receipt', 40, titleY + 5, { align: 'center' });
  let headerY = titleY + 15;
  if (resolvedKraPin) {
    doc.text(`Tax PIN: ${resolvedKraPin}`, 40, titleY + 9, { align: 'center' });
    doc.text('----------------------------------------------------', 40, titleY + 14, { align: 'center' });
    headerY = titleY + 19;
  } else {
    doc.text('----------------------------------------------------', 40, titleY + 10, { align: 'center' });
    headerY = titleY + 15;
  }
  if (showInvoiceNumber) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Receipt #: ${tx.receiptNumber}`, 6, headerY);
    headerY += 4;
  }
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formattedDate}`, 6, headerY);
  headerY += 4;
  doc.text(`Sold By: ${resolveSellerNameFromFields(tx, 'Store Account')}`, 6, headerY);
  headerY += 4;
  doc.text(`Customer: ${tx.customerName || 'Walk-in'}`, 6, headerY);
  headerY += 4;
  if (tx.billingPartyName) {
    doc.text(`Billing Party: ${tx.billingPartyName}`, 6, headerY);
    headerY += 4;
  }
  if (tx.customerPoNumber) {
    doc.text(`Customer PO: ${tx.customerPoNumber}`, 6, headerY);
    headerY += 4;
  }
  if (tx.isEtimsRequested) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Fiscal Ref CUIN: ${tx.cuin || 'VERIFIED'}`, 6, headerY);
    headerY += 4;
    doc.setFont('helvetica', 'normal');
    if (tx.customerKraPin) {
      doc.text(`Buyer Tax PIN: ${tx.customerKraPin}`, 6, headerY);
      headerY += 4;
    }
  }
  doc.text('----------------------------------------------------', 40, headerY, { align: 'center' });

  let y = headerY + 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Item', 6, y);
  doc.text('Qty', 45, y);
  doc.text('Total', 74, y, { align: 'right' });

  y += 4;
  doc.setFont('helvetica', 'normal');

  tx.items.forEach((it) => {
    // Truncate long item names
    const shortName = it.product.name.length > 20 ? it.product.name.slice(0, 18) + '..' : it.product.name;
    doc.text(shortName, 6, y);
    const freeTag = it.freeQuantity ? ` +${it.freeQuantity}free` : '';
    if (it.discount > 0) {
      doc.text(`${it.quantity}${freeTag} x ${formatMoney(it.unitPrice - it.discount)}`, 45, y);
    } else {
      doc.text(`${it.quantity}${freeTag} x ${formatMoney(it.unitPrice)}`, 45, y);
    }
    doc.text(formatMoney(it.total), 74, y, { align: 'right' });
    y += 5;
  });

  doc.text('----------------------------------------------------', 40, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.text('Subtotal:', 6, y);
  doc.text(formatMoney(tx.subtotal, { showDecimals: true }), 74, y, { align: 'right' });
  y += 4;

  if (tx.discountTotal > 0) {
    doc.text('Discount:', 6, y);
    doc.text(`-${formatMoney(tx.discountTotal, { showDecimals: true })}`, 74, y, { align: 'right' });
    y += 4;
  }

  if ((tx.additionalChargeAmount || 0) > 0) {
    doc.text(`${tx.additionalChargeLabel || 'Additional Charge'}:`, 6, y);
    doc.text(`+${formatMoney(Number(tx.additionalChargeAmount), { showDecimals: true })}`, 74, y, { align: 'right' });
    y += 4;
  }

  if (tx.roundOffAmount) {
    doc.text('Round Off:', 6, y);
    doc.text(`${tx.roundOffAmount > 0 ? '+' : ''}${formatMoney(tx.roundOffAmount, { showDecimals: true })}`, 74, y, { align: 'right' });
    y += 4;
  }

  if (showTax && tx.taxTotal > 0) {
    const rateTxt = options?.taxRatePercent ? ` (${options.taxRatePercent}%)` : '';
    doc.text(`Sales Tax / VAT${rateTxt}:`, 6, y);
    doc.text(formatMoney(tx.taxTotal, { showDecimals: true }), 74, y, { align: 'right' });
    y += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Grand Total:', 6, y);
  doc.text(formatMoney(tx.grandTotal, { showDecimals: true }), 74, y, { align: 'right' });
  y += 5;

  if ((tx.depositAppliedAmount || 0) > 0) {
    doc.text('Deposit Credit Applied:', 6, y);
    doc.text(formatMoney(Number(tx.depositAppliedAmount), { showDecimals: true }), 74, y, { align: 'right' });
    y += 4;
  }

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Amount Paid:`, 6, y);
  doc.text(formatMoney(tx.amountPaid, { showDecimals: true }), 74, y, { align: 'right' });
  y += 4;

  if (tx.balanceDue > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(220, 38, 38);
    doc.text(`Balance Due (Credit):`, 6, y);
    doc.text(formatMoney(tx.balanceDue, { showDecimals: true }), 74, y, { align: 'right' });
    doc.setTextColor(0, 0, 0);
    y += 4;
  }

  if (tx.dueDate) {
    const dueInfo = getDueDateStatus(tx.dueDate, tx.dueTime, tx.balanceDue);
    doc.setFont('helvetica', 'bold');
    if (dueInfo.isOverdue) {
      doc.setTextColor(220, 38, 38);
    }
    doc.text('Payment Due:', 6, y);
    doc.text(
      `${dueInfo.formattedDate}${dueInfo.isOverdue ? ' (OVERDUE)' : ''}`,
      74,
      y,
      { align: 'right' }
    );
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    y += 4;
  }

  if ((tx.returnedAmount || 0) > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text(`Returned / Credit Note:`, 6, y);
    doc.text(`-${formatMoney(Number(tx.returnedAmount), { showDecimals: true })}`, 74, y, { align: 'right' });
    doc.setTextColor(0, 0, 0);
    y += 4;
  }

  y += 3;
  doc.text('Payment Methods:', 6, y);
  y += 4;
  tx.payments.forEach((p) => {
    doc.text(`• ${p.method.toUpperCase()}: ${formatMoney(p.amount)} ${p.reference ? `(${p.reference})` : ''}`, 8, y);
    y += 4;
  });

  y += 4;
  doc.setFont('helvetica', 'bold');
  const footerLine = tx.termsAndConditionsText
    ? tx.termsAndConditionsText.slice(0, 64)
    : 'Thank you for shopping with us!';
  doc.text(footerLine, 40, y, { align: 'center' });

  doc.save(`Receipt_${tx.receiptNumber}.pdf`);
};

/**
 * 9. Export Individual Customer Statement of Account PDF
 */
export const exportCustomerAccountStatementPDF = (customer: Customer, customerTransactions: Transaction[]) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'STATEMENT OF CUSTOMER ACCOUNT & INVOICE HISTORY', `Account: ${customer.name}`);

  // Customer Details summary block
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('CUSTOMER INFORMATION', 14, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Customer Name: ${customer.name}`, 14, 42);
  doc.text(`Phone Number: ${customer.phone}`, 14, 48);
  doc.text(`Email Address: ${customer.email || 'N/A'}`, 14, 54);
  doc.text(`Physical Address: ${customer.address || 'N/A'}`, 14, 60);

  doc.text(`KRA Tax PIN: ${customer.kraPin || 'N/A'}`, 110, 42);
  doc.text(`Customer Type: ${customer.customerType || 'Individual'}`, 110, 48);
  doc.text(`Credit Limit: ${customer.creditLimit ? formatMoney(customer.creditLimit) : 'Standard'}`, 110, 54);
  
  doc.setFont('helvetica', 'bold');
  if (customer.currentBalanceDue > 0) {
    doc.setTextColor(220, 38, 38);
    doc.text(`Current Outstanding Balance: ${formatMoney(customer.currentBalanceDue, { showDecimals: true })}`, 110, 60);
  } else {
    doc.setTextColor(22, 163, 74);
    doc.text(`Current Balance: ${formatMoney(0, { showDecimals: true })} (Account Fully Settled)`, 110, 60);
  }
  doc.setTextColor(15, 23, 42);

  // Purchases Table
  const rows = customerTransactions.map((tx) => {
    const itemsList = tx.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ');
    return [
      tx.receiptNumber,
      new Date(tx.date).toLocaleDateString(),
      itemsList,
      formatMoney(tx.grandTotal, { showDecimals: true }),
      formatMoney(tx.amountPaid, { showDecimals: true }),
      formatMoney(tx.balanceDue, { showDecimals: true }),
      tx.paymentStatus.toUpperCase()
    ];
  });

  autoTable(doc, {
    startY: 68,
    head: [['Receipt #', 'Date', 'Purchased Items', 'Total', 'Paid', 'Balance', 'Status']],
    body: rows.length > 0 ? rows : [['-', '-', 'No direct transaction history recorded', '0.00', '0.00', '0.00', '-']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 100;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  doc.text('Payment Remittance: M-Pesa Buy Goods Till #789012 or Paybill 247247 Acc 0180293. Thank you!', 14, finalY + 10);

  doc.save(`Statement_${customer.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 10. Export Supplier Statement & Catalog Summary PDF
 */
export const exportSupplierAccountStatementPDF = (supplier: Supplier, supplierProducts: Product[]) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'SUPPLIER ACCOUNTS PAYABLE & CATALOG STATEMENT', `Supplier: ${supplier.name}`);

  // Supplier Details
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('SUPPLIER VENDOR PROFILE', 14, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Company: ${supplier.name}`, 14, 42);
  doc.text(`Contact Person: ${supplier.contactPerson}`, 14, 48);
  doc.text(`Phone: ${supplier.phone}`, 14, 54);
  doc.text(`Email: ${supplier.email}`, 14, 60);

  doc.text(`Address: ${supplier.address}`, 110, 42);
  doc.text(`Tax PIN: ${supplier.kraPin || 'N/A'}`, 110, 48);
  doc.text(`Payment Terms: ${supplier.paymentTerms || 'Standard'}`, 110, 54);
  
  doc.setFont('helvetica', 'bold');
  if ((supplier.currentBalanceDue || 0) > 0) {
    doc.setTextColor(220, 38, 38);
    doc.text(`Accounts Payable (Owed): ${formatMoney(supplier.currentBalanceDue || 0, { showDecimals: true })}`, 110, 60);
  } else {
    doc.setTextColor(22, 163, 74);
    doc.text(`Payable Balance: ${formatMoney(0, { showDecimals: true })} (All Invoices Paid)`, 110, 60);
  }
  doc.setTextColor(15, 23, 42);

  // Supplied Products Catalog Table
  const rows = supplierProducts.map((p) => [
    p.sku,
    p.name,
    p.category,
    formatMoney(p.costPrice, { showDecimals: true }),
    formatMoney(p.sellingPrice, { showDecimals: true }),
    `${p.stockQuantity} ${p.unit}`,
    p.stockQuantity <= p.minStockAlert ? 'LOW STOCK - REORDER' : 'IN STOCK'
  ]);

  autoTable(doc, {
    startY: 68,
    head: [['SKU', 'Product Name', 'Category', 'Unit Cost', 'Selling Price', 'Current Stock', 'Status']],
    body: rows.length > 0 ? rows : [['-', 'No products currently mapped to this supplier', '-', '0.00', '0.00', '0', '-']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 100;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Total Lifetime Restock Value from ${supplier.name}: ${formatMoney(supplier.totalSuppliedValue, { showDecimals: true })}`, 14, finalY + 10);

  doc.save(`Supplier_Statement_${supplier.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 13. Export Staff Commission Statement PDF
 */
export const exportCommissionStatementPDF = (
  worker: User,
  transactions: Transaction[],
  periodLabel: string,
  summary: { totalSales: number; commissionEarned: number; commissionRate: number; modelName: string; count: number }
) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'WORKER SALES COMMISSION STATEMENT', `Period: ${periodLabel}`);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('WORKER EARNINGS & ATTRIBUTED SALES BREAKDOWN', 14, 36);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Staff Name: ${worker.name}`, 14, 43);
  doc.text(`Role: ${worker.role}`, 14, 49);
  doc.text(`Email: ${worker.email}`, 14, 55);

  doc.text(`Commission Model: ${summary.modelName}`, 110, 43);
  doc.text(`Total Attributed Sales: ${formatMoney(summary.totalSales, { showDecimals: true })} (${summary.count} sales)`, 110, 49);
  
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text(`Total Commission Earned: ${formatMoney(summary.commissionEarned, { showDecimals: true })}`, 110, 55);
  doc.setTextColor(15, 23, 42);

  const rows = transactions.map((tx) => {
    const commAmt = tx.cashierCommissionAmount || Math.round(tx.grandTotal * ((tx.cashierCommissionRate || 5) / 100));
    return [
      tx.receiptNumber,
      new Date(tx.date).toLocaleDateString() + ' ' + new Date(tx.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      tx.customerName || 'Walk-in',
      tx.items.length.toString(),
      formatMoney(tx.grandTotal, { showDecimals: true }),
      tx.commissionModelApplied || `${tx.cashierCommissionRate || 5}%`,
      formatMoney(commAmt, { showDecimals: true }),
    ];
  });

  autoTable(doc, {
    startY: 63,
    head: [['Receipt #', 'Date & Time', 'Customer', 'Items', 'Sale Total', 'Rate / Model', 'Comm. Earned']],
    body: rows.length > 0 ? rows : [['-', '-', 'No sales recorded in this period', '-', '0.00', '-', '0.00']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 120;

  // Summary box
  doc.setFillColor(248, 250, 252);
  doc.rect(14, finalY + 6, 182, 32, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(14, finalY + 6, 182, 32, 'S');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('STATEMENT SUMMARY & AUTHORIZATION', 20, finalY + 14);

  doc.setFont('helvetica', 'normal');
  doc.text(`Total Attributed Revenue: ${formatMoney(summary.totalSales, { showDecimals: true })}`, 20, finalY + 22);
  doc.text(`Net Commission Payable: ${formatMoney(summary.commissionEarned, { showDecimals: true })}`, 20, finalY + 28);

  doc.text('Staff Signature: _______________________', 110, finalY + 22);
  doc.text('Authorized By: ________________________', 110, finalY + 28);

  doc.save(`Commission_Statement_${worker.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 14. Export Commission Payout Slip / Voucher PDF
 */
export const exportCommissionPayoutSlipPDF = (payout: StaffCommissionPayout) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'COMMISSION PAYMENT VOUCHER / PAYSLIP', `Voucher ID: ${payout.id}`);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('OFFICIAL COMMISSION DISBURSEMENT RECEIPT', 14, 36);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Employee Name: ${payout.employeeName}`, 14, 43);
  doc.text(`Date / Period: ${payout.date}`, 14, 49);
  doc.text(`Total Sales Base: ${formatMoney(payout.totalSalesAmount, { showDecimals: true })} (${payout.salesCount} orders)`, 14, 55);

  doc.text(`Payment Method: ${(payout.paymentMethod || 'mpesa').toUpperCase()}`, 110, 43);
  doc.text(`Disbursed By: ${payout.paidBy || 'Admin'}`, 110, 49);
  doc.text(`Reference No: ${payout.referenceNo || 'N/A'}`, 110, 55);

  const rows = [
    ['Gross Attributed Sales', formatMoney(payout.totalSalesAmount, { showDecimals: true })],
    ['Effective Commission Rate', `${payout.commissionRate}%`],
    ['Gross Commission Earned', formatMoney(payout.commissionEarned, { showDecimals: true })],
    ['Worker Loan / Advance Deduction', payout.loanDeduction ? `- ${formatMoney(payout.loanDeduction, { showDecimals: true })}` : formatMoney(0, { showDecimals: true })],
    ['Net Amount Paid to Worker', formatMoney(payout.paidAmount, { showDecimals: true })],
    ['Disbursement Status', payout.status],
    ['Payment Timestamp', payout.paidAt ? new Date(payout.paidAt).toLocaleString() : new Date().toLocaleString()],
    ['Audit Notes', payout.notes || 'Routine sales commission disbursement'],
  ];

  autoTable(doc, {
    startY: 63,
    head: [['Item / Parameter', 'Details / Amount']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 4 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 130;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('I hereby confirm receipt of the above sales commission disbursement.', 14, finalY + 14);

  doc.text('Employee Signature: ________________________', 14, finalY + 28);
  doc.text('Approving Manager Signature: ________________________', 110, finalY + 28);

  doc.save(`Commission_Voucher_${payout.employeeName.replace(/\s+/g, '_')}_${payout.id}.pdf`);
};

/**
 * 15. Export Product Audit Report PDF
 * Generates a comprehensive PDF summary of an item's current stock, valuation,
 * restock batch procurement history, and customer sales movement.
 */
export const exportItemAuditReportPDF = (params: {
  product: Product;
  restockRecords: RestockRecord[];
  transactions: Transaction[];
  storeName?: string;
  auditorName?: string;
  qrDataUrl?: string;
}) => {
  const {
    product,
    restockRecords,
    transactions,
    storeName = 'Rofani POS',
    auditorName = 'Store Manager',
    qrDataUrl,
  } = params;

  const doc = new jsPDF();
  addReportHeader(
    doc,
    'ITEM AUDIT & STOCK SUMMARY REPORT',
    `SKU: ${product.sku || 'N/A'} | Barcode: ${product.barcode || 'N/A'}`
  );

  // Filter restock batches for this product
  const batches = restockRecords
    .filter((r) => r.productId === product.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Filter sales for this product
  const sales = transactions
    .flatMap((tx) =>
      tx.items
        .filter((it) => it.product.id === product.id)
        .map((it) => ({
          receiptNumber: tx.receiptNumber,
          date: tx.date,
          customerName: tx.customerName || 'Walk-in Customer',
          cashierName: tx.cashierName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          total: it.total,
          profit: it.total - (it.product.costPrice || product.costPrice) * it.quantity,
        }))
    )
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalUnitsSold = sales.reduce((sum, s) => sum + s.quantity, 0);
  const totalRevenue = sales.reduce((sum, s) => sum + s.total, 0);
  const totalProfit = sales.reduce((sum, s) => sum + s.profit, 0);
  const totalRestockedUnits = batches.reduce((sum, b) => sum + b.quantityAdded, 0);
  const totalRestockedCost = batches.reduce((sum, b) => sum + b.totalCost, 0);

  const profitPerUnit = Math.max(0, product.sellingPrice - product.costPrice);
  const marginPct = product.sellingPrice > 0 ? (profitPerUnit / product.sellingPrice) * 100 : 0;
  const stockValuationCost = product.stockQuantity * product.costPrice;
  const stockValuationRetail = product.stockQuantity * product.sellingPrice;

  const isOutOfStock = product.stockQuantity <= 0;
  const isLowStock = product.stockQuantity <= product.minStockAlert && !isOutOfStock;
  const stockStatusStr = isOutOfStock
    ? 'OUT OF STOCK'
    : isLowStock
    ? 'LOW STOCK ALERT'
    : 'IN STOCK & HEALTHY';

  // Section 1: Product Master Summary Card
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 34, 182, 46, 3, 3, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 34, 182, 46, 3, 3, 'S');

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(product.name, 20, 42);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Category: ${product.category}${product.subcategory ? ` • ${product.subcategory}` : ''}`, 20, 48);
  doc.text(`SKU: ${product.sku} | Barcode: ${product.barcode}`, 20, 54);
  doc.text(`Supplier: ${product.supplierName || 'General Supplier'}`, 20, 60);

  // Status & Stock highlight
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  if (isOutOfStock) {
    doc.setTextColor(220, 38, 38);
  } else if (isLowStock) {
    doc.setTextColor(217, 119, 6);
  } else {
    doc.setTextColor(22, 163, 74);
  }
  doc.text(`Current Stock: ${product.stockQuantity} ${product.unit} (${stockStatusStr})`, 20, 68);
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(`Min Threshold Alert: ${product.minStockAlert} ${product.unit}`, 20, 74);

  // Financial Pricing Box on Right
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`Selling Price: ${formatMoney(product.sellingPrice, { showDecimals: true })}`, 108, 42);
  doc.setFont('helvetica', 'normal');
  doc.text(`Unit Cost: ${formatMoney(product.costPrice, { showDecimals: true })}`, 108, 48);
  doc.text(`Margin: ${marginPct.toFixed(1)}% (Profit: ${formatMoney(profitPerUnit)}/unit)`, 108, 54);
  doc.text(`Shelf Value (at Cost): ${formatMoney(stockValuationCost, { showDecimals: true })}`, 108, 60);
  doc.text(`Shelf Value (at Retail): ${formatMoney(stockValuationRetail, { showDecimals: true })}`, 108, 66);
  doc.text(`Lifetime Units Sold: ${totalUnitsSold} ${product.unit} | Revenue: ${formatMoney(totalRevenue)}`, 108, 72);

  // If QR code is provided, render it on the right side
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', 166, 36, 26, 26);
    } catch (_) {}
  }

  // Section 2: Recent Restock Batches Table
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('RECENT RESTOCK BATCHES', 14, 88);

  const batchRows = batches.slice(0, 15).map((b) => [
    b.batchNo || 'BATCH-STD',
    new Date(b.date).toLocaleDateString(),
    b.supplierName || 'Supplier',
    `+${b.quantityAdded} ${product.unit}`,
    formatMoney(b.unitCost, { showDecimals: true }),
    formatMoney(b.totalCost, { showDecimals: true }),
    b.receivedBy || 'Staff',
    b.notes || '—',
  ]);

  autoTable(doc, {
    startY: 92,
    head: [['Batch #', 'Date', 'Supplier', 'Qty Added', 'Unit Cost', 'Total Cost', 'Received By', 'Notes']],
    body:
      batchRows.length > 0
        ? batchRows
        : [['No Restock Batches Recorded Yet', '', '', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  const nextY = (doc as any).lastAutoTable?.finalY || 130;

  // Section 3: Item Movement & Sales History Table
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('RECENT SALES & TRANSACTION HISTORY', 14, nextY + 10);

  const salesRows = sales.slice(0, 20).map((s) => [
    new Date(s.date).toLocaleDateString(),
    s.receiptNumber,
    s.customerName,
    s.cashierName,
    `${s.quantity} ${product.unit}`,
    formatMoney(s.unitPrice, { showDecimals: true }),
    formatMoney(s.total, { showDecimals: true }),
    formatMoney(s.profit, { showDecimals: true }),
  ]);

  autoTable(doc, {
    startY: nextY + 14,
    head: [['Date', 'Receipt #', 'Customer', 'Cashier', 'Qty Sold', 'Unit Price', 'Total Revenue', 'Gross Profit']],
    body:
      salesRows.length > 0
        ? salesRows
        : [['No Customer Sales Recorded Yet', '', '', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  const finalTableY = (doc as any).lastAutoTable?.finalY || 200;

  // If there's enough room on the current page, add sign-off; otherwise add page
  let certY = finalTableY + 8;
  if (certY > 255) {
    doc.addPage();
    certY = 25;
  }

  // Audit Certification Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, certY, 182, 28, 3, 3, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `AUDIT CERTIFICATION: Verified stock count of ${product.stockQuantity} ${product.unit} on shelf for SKU ${product.sku}. Total Batches: ${batches.length} (+${totalRestockedUnits} units received). Total Lifetime Sales: ${totalUnitsSold} units (${formatMoney(totalRevenue)} revenue).`,
    20,
    certY + 7,
    { maxWidth: 170 }
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Audited By: ${auditorName}`, 20, certY + 22);
  doc.text('Manager Signature: _______________________', 105, certY + 22);

  const cleanSku = (product.sku || 'ITEM').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Audit_Report_${cleanSku}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
};

/**
 * 16. Export Official Worker Salary / Wage Payslip PDF
 */
export const exportSalaryPayslipPDF = (payout: WorkerSalaryPayout) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'OFFICIAL WORKER SALARY / WAGE PAYSLIP', `Payslip ID: ${payout.id}`);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('EMPLOYEE PAYROLL & EARNINGS STATEMENT', 14, 36);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Employee Name: ${payout.employeeName}`, 14, 43);
  doc.text(`Role / Position: ${payout.role}`, 14, 49);
  doc.text(`Pay Period: ${payout.payPeriodLabel} (${payout.startDate} to ${payout.endDate})`, 14, 55);

  const payTypeLabel =
    payout.payType === 'monthly'
      ? 'Monthly Salary'
      : payout.payType === 'daily'
      ? 'Daily Wage'
      : 'Hourly Rate';

  doc.text(`Pay Structure: ${payTypeLabel} (${payout.payCycle})`, 115, 43);
  doc.text(`Payment Method: ${(payout.paymentMethod || 'mpesa').toUpperCase()}`, 115, 49);
  doc.text(`Reference No: ${payout.referenceNo || 'N/A'}`, 115, 55);

  const unitLabel =
    payout.payType === 'monthly'
      ? `${payout.unitsWorked} month(s)`
      : payout.payType === 'daily'
      ? `${payout.unitsWorked} day(s)`
      : `${payout.unitsWorked} hr(s)`;

  const rows = [
    [`Base Rate (${payTypeLabel})`, formatMoney(payout.baseRate, { showDecimals: true })],
    ['Units / Attendance Worked', unitLabel],
    ['Base Salary / Wage Earned', formatMoney(payout.basePayEarned, { showDecimals: true })],
    ['Fixed Allowances (Transport / Meal / Housing)', formatMoney(payout.allowances, { showDecimals: true })],
    ['Overtime / Bonus / Additions', formatMoney(payout.overtimeOrBonus, { showDecimals: true })],
    ['GROSS EARNINGS', formatMoney(payout.grossPay, { showDecimals: true })],
    ['Salary Advance / Worker Loan Deduction', payout.loanDeduction > 0 ? `- ${formatMoney(payout.loanDeduction, { showDecimals: true })}` : formatMoney(0, { showDecimals: true })],
    [
      `Other Deductions${payout.otherDeductionReason ? ` (${payout.otherDeductionReason})` : ''}`,
      payout.otherDeductions > 0 ? `- ${formatMoney(payout.otherDeductions, { showDecimals: true })}` : formatMoney(0, { showDecimals: true }),
    ],
    ['NET SALARY / WAGE PAID', formatMoney(payout.netPayPaid, { showDecimals: true })],
    ['Disbursed By', payout.paidBy || 'Admin'],
    ['Payment Timestamp', payout.paidAt ? new Date(payout.paidAt).toLocaleString() : new Date().toLocaleString()],
    ['Payroll Notes', payout.notes || 'Routine salary & wage disbursement'],
  ];

  autoTable(doc, {
    startY: 63,
    head: [['Earnings & Deductions Component', 'Details / Amount']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3.5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 145;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('I hereby acknowledge receipt of the above net salary / wage disbursement.', 14, finalY + 14);
  doc.text('Employee Signature: ________________________', 14, finalY + 28);
  doc.text('Approving Manager Signature: ________________________', 110, finalY + 28);

  const safeName = payout.employeeName.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Payslip_${safeName}_${payout.startDate || payout.id}.pdf`);
};

/**
 * 17. Export Payroll Summary Register PDF
 */
export const exportPayrollSummaryPDF = (payouts: WorkerSalaryPayout[], periodLabel: string) => {
  const doc = new jsPDF();
  addReportHeader(doc, 'STAFF SALARIES & WAGES PAYROLL REGISTER', `Period: ${periodLabel}`);

  const totalGross = payouts.reduce((s, p) => s + p.grossPay, 0);
  const totalDeductions = payouts.reduce((s, p) => s + p.loanDeduction + p.otherDeductions, 0);
  const totalNet = payouts.reduce((s, p) => s + p.netPayPaid, 0);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total Payouts: ${payouts.length}   |   Gross Pay: ${formatMoney(totalGross)}   |   Deductions: ${formatMoney(totalDeductions)}   |   Net Paid: ${formatMoney(totalNet)}`,
    14,
    36
  );

  const rows = payouts.map((p) => [
    p.paidAt ? new Date(p.paidAt).toLocaleDateString() : p.endDate,
    p.employeeName,
    p.payType === 'monthly' ? 'Monthly' : p.payType === 'daily' ? 'Daily' : 'Hourly',
    formatMoney(p.basePayEarned),
    formatMoney(p.allowances + p.overtimeOrBonus),
    formatMoney(p.loanDeduction + p.otherDeductions),
    formatMoney(p.netPayPaid),
    (p.paymentMethod || 'mpesa').toUpperCase(),
  ]);

  autoTable(doc, {
    startY: 42,
    head: [['Paid Date', 'Worker', 'Type', 'Base Pay', 'Allow/Bonus', 'Deductions', 'Net Paid', 'Method']],
    body: rows.length > 0 ? rows : [['No salary payouts recorded', '', '', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 3 },
  });

  doc.save(`Payroll_Register_${new Date().toISOString().slice(0, 10)}.pdf`);
};

/**
 * 18. Export Official Rofani POS Platform Subscription Invoice PDF
 * Always uses Rofani POS's Official Master KRA PIN (A003466239X) as the SaaS billing issuer.
 */
export interface SubscriptionInvoiceData {
  invoiceNumber: string;
  storeName: string;
  storeEmail?: string;
  storePhone?: string;
  customerKraPin?: string;
  planName: string;
  durationDays: number;
  amount: number;
  paymentRef?: string;
  paymentMethod?: string;
  issuedAt: string;
  expiresAt?: string;
}

export const exportSubscriptionInvoicePDF = (invoice: SubscriptionInvoiceData) => {
  const doc = new jsPDF();
  addReportHeader(
    doc,
    'OFFICIAL SUBSCRIPTION TAX INVOICE',
    `Invoice #: ${invoice.invoiceNumber}`,
    'ROFANI POS PLATFORM'
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('ISSUER (PLATFORM PROVIDER)', 14, 38);
  doc.text('BILLED TO (MERCHANT STORE)', 112, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Rofani POS Technologies', 14, 44);
  doc.setFont('helvetica', 'bold');
  doc.text(`Official KRA PIN: ${ROFANI_MASTER_KRA_PIN}`, 14, 50);
  doc.setFont('helvetica', 'normal');
  doc.text('Lipa na M-Pesa Buy Goods Till: 1833804', 14, 56);
  doc.text(`Support: ${SUPPORT_PHONE_PRIMARY} / ${SUPPORT_PHONE_SECONDARY}`, 14, 62);
  doc.text(`Email: ${SUPPORT_EMAIL}`, 14, 68);

  doc.setFont('helvetica', 'bold');
  doc.text((invoice.storeName || 'Subscriber Store').toUpperCase(), 112, 44);
  doc.setFont('helvetica', 'normal');
  doc.text(`Owner Email: ${invoice.storeEmail || 'N/A'}`, 112, 50);
  doc.text(`Phone: ${invoice.storePhone || 'N/A'}`, 112, 56);
  doc.text(`Client KRA PIN: ${invoice.customerKraPin || 'Not Provided'}`, 112, 62);
  doc.text(
    `Issued Date: ${new Date(invoice.issuedAt).toLocaleDateString()}`,
    112,
    68
  );

  autoTable(doc, {
    startY: 78,
    head: [['Description', 'Duration', 'Payment Reference', 'Method', 'Amount (KE)']],
    body: [
      [
        `Rofani POS Cloud License — ${invoice.planName}`,
        `${invoice.durationDays} Days`,
        invoice.paymentRef || 'M-PESA / SUBSCRIPTION',
        (invoice.paymentMethod || 'M-PESA').replace(/_/g, ' ').toUpperCase(),
        `KE ${Number(invoice.amount || 0).toLocaleString()}`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 4 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 115;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total Paid: KE ${Number(invoice.amount || 0).toLocaleString()}`,
    196,
    finalY + 12,
    { align: 'right' }
  );

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  if (invoice.expiresAt) {
    doc.text(
      `License Active Until: ${new Date(invoice.expiresAt).toLocaleDateString()}`,
      14,
      finalY + 12
    );
  }
  doc.text(
    `Issued by Rofani POS (KRA PIN: ${ROFANI_MASTER_KRA_PIN}) • Thank you for your business!`,
    14,
    finalY + 24
  );

  const safeStore = (invoice.storeName || 'Store').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Rofani_Subscription_Invoice_${safeStore}_${invoice.invoiceNumber}.pdf`);
};

/**
 * 16. Export Customer Goods Return & Credit Note PDF (with Stock Restoration & KRA eTIMS Ref)
 */
export const exportCustomerReturnPDF = (
  ret: CustomerReturnRecord,
  options?: { storeName?: string; storeKraPin?: string }
) => {
  const doc = new jsPDF();
  const storeName = options?.storeName || 'Rofani POS';
  const resolvedKraPin = resolveActiveStoreKraPin(options?.storeKraPin);

  addReportHeader(
    doc,
    ret.isEtimsCreditNote
      ? 'CUSTOMER RETURN & KRA e-TIMS CREDIT NOTE'
      : 'CUSTOMER GOODS RETURN & CREDIT NOTE SLIP',
    `Return #: ${ret.returnNumber} | Credit Note #: ${ret.creditNoteNumber}`,
    storeName
  );

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('RETURN & FISCAL REFERENCE', 14, 36);
  doc.text('CUSTOMER & SETTLEMENT SUMMARY', 110, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Return Slip #: ${ret.returnNumber}`, 14, 42);
  doc.text(`Credit Note #: ${ret.creditNoteNumber}`, 14, 47);
  doc.text(`Original Receipt #: ${ret.originalReceiptNumber}`, 14, 52);
  doc.text(`Return Date: ${new Date(ret.date).toLocaleString()}`, 14, 57);
  doc.text(`Seller Tax PIN: ${resolvedKraPin || 'N/A'}`, 14, 62);
  if (ret.originalCuin || ret.creditNoteCuin) {
    doc.text(
      `eTIMS Refs: Orig CUIN ${ret.originalCuin || 'N/A'} | CN CUIN ${ret.creditNoteCuin || 'READY'}`,
      14,
      67
    );
  }

  doc.text(`Customer: ${ret.customerName}`, 110, 42);
  doc.text(`Phone: ${ret.customerPhone || 'N/A'}`, 110, 47);
  doc.text(`Processed By: ${ret.processedBy}`, 110, 52);
  doc.text(`Refund Mode: ${ret.refundMode.replace(/_/g, ' ').toUpperCase()}`, 110, 57);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Total Return Value: ${formatMoney(ret.totalRefundAmount, { showDecimals: true })}`,
    110,
    62
  );
  doc.setFont('helvetica', 'normal');
  doc.text(`Reason: ${ret.reason}`, 110, 67);

  const itemRows = ret.items.map((item) => [
    item.productName,
    `${item.quantityReturned} / ${item.quantitySold} ${item.unit || 'pcs'}`,
    formatMoney(item.unitPrice),
    formatMoney(item.refundSubtotal, { showDecimals: true }),
    item.addedBackToStock
      ? `RESELLABLE (+${item.quantityReturned} Restocked${
          item.stockAfterReturn !== undefined ? ` -> Stock: ${item.stockAfterReturn}` : ''
        })`
      : 'DAMAGED / WRITE-OFF (0 Restocked)',
  ]);

  autoTable(doc, {
    startY: 75,
    head: [['Product', 'Returned / Sold', 'Unit Price', 'Refund Value', 'Stock Restoration Action']],
    body: itemRows,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 120;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('FINANCIAL & INVENTORY RECONCILIATION', 14, finalY + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `• Cash / M-Pesa Refund Paid Out: ${formatMoney(ret.cashRefundAmount, { showDecimals: true })}${
      ret.cashRefundChannel ? ` (${ret.cashRefundChannel.toUpperCase()}${ret.cashRefundRef ? ` - ${ret.cashRefundRef}` : ''})` : ''
    }`,
    14,
    finalY + 16
  );
  doc.text(
    `• Debt Balance Offset: ${formatMoney(ret.debtReducedAmount, { showDecimals: true })}`,
    14,
    finalY + 21
  );
  doc.text(
    `• Store Deposit Credit Issued: ${formatMoney(ret.creditIssuedAmount, { showDecimals: true })}`,
    14,
    finalY + 26
  );
  doc.text(
    `• Stock Restored to Sellable Inventory: ${ret.restockedTotalUnits} unit(s) | Damaged Write-Off: ${ret.damagedTotalUnits} unit(s)`,
    14,
    finalY + 31
  );

  doc.save(`Return_CreditNote_${ret.creditNoteNumber}.pdf`);
};


