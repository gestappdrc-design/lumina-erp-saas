
import React, { useState, useMemo } from 'react';
import { PartnerStatement, CurrencyStatement, StatementLine, Partner, PartnerType, Currency } from '../types';
import { useData } from '../DataContext';
import { generateStatementPDF, preloadLogoAsPng } from './PdfGenerator';
import { ExcelIcon } from './icons/ExcelIcon';
// xlsx is lazy-loaded on demand to keep it out of the initial bundle.
const loadXLSX = () => import('xlsx');
import { Download, FileText, ArrowLeft, Calendar, DollarSign, TrendingUp, TrendingDown } from 'lucide-react';

interface PartnerStatementProps {
  partner: Partner;
  onBack: () => void;
}

export const PartnerStatementView: React.FC<PartnerStatementProps> = ({ partner, onBack }) => {
  const { companySettings, docSettings, getFilteredInvoices, getFilteredPayments } = useData();
  
  // 🔒 Get tenant-filtered data
  const tenantInvoices = getFilteredInvoices();
  const tenantPayments = getFilteredPayments();
  
  const [periodStart, setPeriodStart] = useState<string>(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 3); // Last 3 months by default
    return date.toISOString().split('T')[0];
  });
  
  const [periodEnd, setPeriodEnd] = useState<string>(new Date().toISOString().split('T')[0]);

  // Generate statement data
  const statement = useMemo<PartnerStatement>(() => {
    console.log('🔍 Partner Statement Debug:', {
      partnerId: partner.id,
      partnerName: partner.name,
      totalInvoices: tenantInvoices.length,
      totalPayments: tenantPayments.length,
      periodStart,
      periodEnd
    });

    // Filter invoices for this partner (only VALIDATED and PAID invoices)
    const partnerInvoices = tenantInvoices.filter(inv => 
      inv.partnerId === partner.id &&
      (inv.status === 'VALIDATED' || inv.status === 'PAID') &&
      inv.date >= periodStart &&
      inv.date <= periodEnd
    );

    console.log('📄 Filtered Invoices:', partnerInvoices.length, partnerInvoices);

    // Filter payments for this partner's invoices
    const invoiceIds = partnerInvoices.map(inv => inv.id);
    const partnerPayments = tenantPayments.filter(pay => 
      invoiceIds.includes(pay.invoiceId) &&
      pay.status === 'COMPLETED' &&  // Only completed payments
      pay.date >= periodStart &&
      pay.date <= periodEnd
    );

    console.log('💰 Filtered Payments:', partnerPayments.length, partnerPayments);

    // Group transactions by currency
    const currenciesMap = new Map<Currency, { invoices: any[], payments: any[] }>();

    partnerInvoices.forEach(inv => {
      if (!currenciesMap.has(inv.currency)) {
        currenciesMap.set(inv.currency, { invoices: [], payments: [] });
      }
      currenciesMap.get(inv.currency)!.invoices.push(inv);
    });

    partnerPayments.forEach(pay => {
      if (!currenciesMap.has(pay.currency)) {
        currenciesMap.set(pay.currency, { invoices: [], payments: [] });
      }
      currenciesMap.get(pay.currency)!.payments.push(pay);
    });

    console.log('💱 Currencies found:', Array.from(currenciesMap.keys()));

    // Build statement for each currency
    const currencyStatements: CurrencyStatement[] = [];

    currenciesMap.forEach((transactions, currency) => {
      const lines: StatementLine[] = [];
      let runningBalance = 0;

      // Combine invoices and payments for this currency, sort by date
      const allTransactions: Array<{date: string, type: 'invoice' | 'payment', data: any}> = [
        ...transactions.invoices.map(inv => ({ date: inv.date, type: 'invoice' as const, data: inv })),
        ...transactions.payments.map(pay => ({ date: pay.date, type: 'payment' as const, data: pay }))
      ];

      allTransactions.sort((a, b) => a.date.localeCompare(b.date));

      // Build lines with running balance
      allTransactions.forEach(transaction => {
        if (transaction.type === 'invoice') {
          const inv = transaction.data;
          const debit = partner.type === PartnerType.CLIENT ? inv.total : 0;
          const credit = partner.type === PartnerType.SUPPLIER ? inv.total : 0;
          
          runningBalance += (partner.type === PartnerType.CLIENT ? debit : -credit);

          lines.push({
            date: inv.date,
            reference: inv.reference,
            description: `${inv.type} - ${inv.items.length} item(s)`,
            type: 'INVOICE',
            debit,
            credit,
            balance: runningBalance,
            currency: inv.currency,
            invoiceId: inv.id,
            status: inv.status
          });
        } else {
          const pay = transaction.data;
          const debit = partner.type === PartnerType.SUPPLIER ? pay.amount : 0;
          const credit = partner.type === PartnerType.CLIENT ? pay.amount : 0;
          
          runningBalance -= (partner.type === PartnerType.CLIENT ? credit : -debit);

          lines.push({
            date: pay.date,
            reference: pay.reference,
            description: `Payment - ${pay.method.replace('_', ' ')}`,
            type: 'PAYMENT',
            debit,
            credit,
            balance: runningBalance,
            currency: pay.currency,
            paymentId: pay.id
          });
        }
      });

      const totalDebits = lines.reduce((sum, line) => sum + line.debit, 0);
      const totalCredits = lines.reduce((sum, line) => sum + line.credit, 0);
      const closingBalance = partner.type === PartnerType.CLIENT 
        ? totalDebits - totalCredits 
        : totalCredits - totalDebits;

      currencyStatements.push({
        currency,
        openingBalance: 0, // Simplified - could calculate from previous period
        lines,
        totalDebits,
        totalCredits,
        closingBalance
      });
    });

    // Sort currency statements (USD first, then alphabetically)
    currencyStatements.sort((a, b) => {
      if (a.currency === 'USD') return -1;
      if (b.currency === 'USD') return 1;
      return a.currency.localeCompare(b.currency);
    });

    return {
      partnerId: partner.id,
      partnerName: partner.name,
      partnerType: partner.type,
      generatedAt: new Date().toISOString(),
      periodStart,
      periodEnd,
      currencyStatements
    };
  }, [partner, tenantInvoices, tenantPayments, periodStart, periodEnd]);

  // Export to Excel (.xlsx) — one sheet per currency
  const exportToCSV = async () => {
    const XLSX = await loadXLSX();
    const wb = XLSX.utils.book_new();

    statement.currencyStatements.forEach(currStmt => {
      const headerRows: (string | number)[][] = [
        [`Account Statement - ${partner.name}`],
        [`Period: ${periodStart} to ${periodEnd}`],
        [`Generated: ${new Date().toLocaleDateString()}`],
        [`Currency: ${currStmt.currency}`],
        [],
        ['Date', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'],
      ];
      const dataRows = currStmt.lines.map(line => [
        line.date,
        line.reference,
        line.description,
        Number(line.debit.toFixed(2)),
        Number(line.credit.toFixed(2)),
        Number(line.balance.toFixed(2)),
      ]);
      const totals = [
        '', '', 'TOTALS:',
        Number(currStmt.totalDebits.toFixed(2)),
        Number(currStmt.totalCredits.toFixed(2)),
        Number(currStmt.closingBalance.toFixed(2)),
      ];
      const aoa = [...headerRows, ...dataRows, [], totals];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, currStmt.currency.slice(0, 31));
    });

    const safeName = partner.name.replace(/\s+/g, '_');
    XLSX.writeFile(wb, `statement_${safeName}_${periodStart}_${periodEnd}.xlsx`);
  };

  // Export to PDF using professional templates
  const exportToPDF = async () => {
    try {
      // Preload the company logo as a clean PNG so jsPDF embeds it reliably
      // regardless of the original format (PNG / JPEG / WebP / remote URL).
      let settingsForPdf = companySettings;
      if (companySettings?.logoUrl) {
        const normalizedLogo = await preloadLogoAsPng(companySettings.logoUrl);
        if (normalizedLogo) {
          settingsForPdf = { ...companySettings, logoUrl: normalizedLogo };
        }
      }
      generateStatementPDF(statement, partner, settingsForPdf, docSettings, formatCurrency);
    } catch (error) {
      console.error('[Statement] PDF export failed:', error);
      alert('Failed to generate PDF. Please make sure jsPDF library is loaded.');
    }
  };

  const formatCurrency = (amount: number, currency: Currency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button 
          onClick={onBack}
          className="flex items-center text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
        >
          <ArrowLeft size={20} className="mr-2" />
          Back to Partners
        </button>
        
        <div className="flex gap-2">
          <button
            onClick={exportToCSV}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <ExcelIcon size={18} />
            Export Excel
          </button>
          <button
            onClick={exportToPDF}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            <FileText size={18} />
            Export PDF
          </button>
        </div>
      </div>

      {/* Partner Info & Period Selection */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              {partner.name}
            </h2>
            <p className="text-sm text-gray-500">
              <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                partner.type === PartnerType.CLIENT 
                  ? 'bg-blue-100 text-blue-700' 
                  : 'bg-orange-100 text-orange-700'
              }`}>
                {partner.type}
              </span>
            </p>
            <p className="text-sm text-gray-500 mt-2">{partner.email}</p>
            <p className="text-sm text-gray-500">{partner.phone}</p>
          </div>

          <div className="flex items-center gap-4">
            <Calendar size={20} className="text-gray-400" />
            <div>
              <label className="block text-xs text-gray-500 mb-1">From</label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="border rounded px-3 py-1.5 text-sm dark:bg-gray-700 dark:border-gray-600"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">To</label>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="border rounded px-3 py-1.5 text-sm dark:bg-gray-700 dark:border-gray-600"
              />
            </div>
          </div>

          <div className="flex items-center justify-end">
            <div className="text-center">
              <p className="text-xs text-gray-500 mb-2">Account Status</p>
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                Multi-Currency Statement
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {statement.currencyStatements.length} {statement.currencyStatements.length === 1 ? 'Currency' : 'Currencies'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* No data message */}
      {statement.currencyStatements.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-12 text-center">
          <FileText size={64} className="mx-auto text-gray-300 dark:text-gray-600 mb-4" />
          <p className="text-gray-500 dark:text-gray-400 font-medium text-lg mb-2">
            No transactions found for this period
          </p>
          <p className="text-sm text-gray-400 dark:text-gray-500">
            Try adjusting the date range or create validated invoices for this partner
          </p>
        </div>
      ) : (
        // Loop through each currency statement
        statement.currencyStatements.map((currStmt, currencyIndex) => (
          <div key={currStmt.currency} className="space-y-4">
            {/* Currency Header with Summary Cards */}
            <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg p-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-bold">{currStmt.currency}</h3>
                  <p className="text-sm opacity-90">Currency Statement</p>
                </div>
                <div className="text-right">
                  <p className="text-xs opacity-75">Closing Balance</p>
                  <p className={`text-2xl font-bold ${
                    currStmt.closingBalance > 0 
                      ? 'text-yellow-300' 
                      : currStmt.closingBalance < 0 
                      ? 'text-red-300' 
                      : 'text-white'
                  }`}>
                    {formatCurrency(Math.abs(currStmt.closingBalance), currStmt.currency)}
                    {currStmt.closingBalance > 0 && <TrendingUp className="inline ml-2" size={20} />}
                    {currStmt.closingBalance < 0 && <TrendingDown className="inline ml-2" size={20} />}
                  </p>
                  <p className="text-xs opacity-75 mt-1">
                    {currStmt.closingBalance > 0 ? 'Outstanding' : currStmt.closingBalance < 0 ? 'Credit' : 'Settled'}
                  </p>
                </div>
              </div>
            </div>

            {/* Summary Cards for this currency */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-600 dark:text-gray-400">Total Invoiced</p>
                    <p className="text-xl font-bold text-blue-600 dark:text-blue-400">
                      {formatCurrency(currStmt.totalDebits, currStmt.currency)}
                    </p>
                  </div>
                  <DollarSign size={32} className="text-blue-400" />
                </div>
              </div>

              <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4 border border-green-200 dark:border-green-800">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-600 dark:text-gray-400">Total Paid</p>
                    <p className="text-xl font-bold text-green-600 dark:text-green-400">
                      {formatCurrency(currStmt.totalCredits, currStmt.currency)}
                    </p>
                  </div>
                  <DollarSign size={32} className="text-green-400" />
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4 border border-gray-200 dark:border-gray-600">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-600 dark:text-gray-400">Transactions</p>
                    <p className="text-xl font-bold text-gray-900 dark:text-white">
                      {currStmt.lines.length}
                    </p>
                  </div>
                  <FileText size={32} className="text-gray-400" />
                </div>
              </div>
            </div>

            {/* Statement Table for this currency */}
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm overflow-hidden border border-gray-200 dark:border-gray-700">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Reference</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Description</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Debit</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Credit</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {currStmt.lines.map((line, index) => (
                      <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-4 py-3 text-sm text-gray-900 dark:text-white">
                          {line.date}
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span className={`font-medium ${
                            line.type === 'INVOICE' 
                              ? 'text-blue-600 dark:text-blue-400' 
                              : 'text-green-600 dark:text-green-400'
                          }`}>
                            {line.reference}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                          {line.description}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-red-600 dark:text-red-400">
                          {line.debit > 0 ? formatCurrency(line.debit, currStmt.currency) : ''}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-green-600 dark:text-green-400">
                          {line.credit > 0 ? formatCurrency(line.credit, currStmt.currency) : ''}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-bold text-gray-900 dark:text-white">
                          {formatCurrency(line.balance, currStmt.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 dark:bg-gray-700 border-t-2 border-gray-300 dark:border-gray-600">
                    <tr>
                      <td colSpan={3} className="px-4 py-3 text-sm font-bold text-gray-900 dark:text-white text-right">
                        Totals ({currStmt.currency}):
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-red-600 dark:text-red-400 text-right">
                        {formatCurrency(currStmt.totalDebits, currStmt.currency)}
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-green-600 dark:text-green-400 text-right">
                        {formatCurrency(currStmt.totalCredits, currStmt.currency)}
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-gray-900 dark:text-white text-right">
                        {formatCurrency(currStmt.closingBalance, currStmt.currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
};
