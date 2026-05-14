
import React, { useState, useEffect } from 'react';
import { Payment, WorkflowStatus, Currency } from '../types';
import { useData } from '../DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { ExcelIcon } from './icons/ExcelIcon';
// xlsx is lazy-loaded on demand to keep it out of the initial bundle.
const loadXLSX = () => import('xlsx');
import { paymentsAPI, invoicesAPI } from '../services/api';
import { 
  CreditCard, CheckCircle, Filter, 
  Calendar, FileText, TrendingUp, TrendingDown,
  ArrowUpRight, ArrowDownRight, XCircle, Plus, Download, History, Trash2
} from 'lucide-react';

export const PaymentsModule: React.FC = () => {
  const { t } = useLanguage();
  const { payments, setPayments, invoices, setInvoices, getFilteredPayments, getFilteredInvoices, generateDocumentNumber } = useData();
  
  // 🔒 Get tenant-filtered data
  const tenantPayments = getFilteredPayments();
  const tenantInvoices = getFilteredInvoices();
  
  const [activeTab, setActiveTab] = useState<'INCOMING' | 'OUTGOING'>('INCOMING');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PARTIAL' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  
  // Modal states
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedPaymentForAction, setSelectedPaymentForAction] = useState<Payment | null>(null);
  const [addModalInvoiceId, setAddModalInvoiceId] = useState('');
  const [addPaymentAmount, setAddPaymentAmount] = useState('');
  const [addPaymentMethod, setAddPaymentMethod] = useState('BANK_TRANSFER');

  // Keyboard support - Escape to close modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCompleteModal) setShowCompleteModal(false);
        if (showCancelModal) setShowCancelModal(false);
        if (showAddModal) setShowAddModal(false);
        if (showHistoryModal) setShowHistoryModal(false);
        if (showDeleteModal) setShowDeleteModal(false);
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showCompleteModal, showCancelModal, showAddModal, showHistoryModal, showDeleteModal]);

  // --- HELPERS ---
  const formatCurrency = (amount: number, currency: Currency) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  };

  // --- ACTIONS ---
  
  // Complete a pending payment - Open confirmation modal
  const handleCompletePayment = (payment: Payment) => {
    if (payment.status !== 'PENDING') return;
    setSelectedPaymentForAction(payment);
    setShowCompleteModal(true);
  };
  
  // Confirm complete payment
  const confirmCompletePayment = () => {
    if (!selectedPaymentForAction) return;
    
    const historyEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      date: new Date().toISOString().split('T')[0],
      amount: selectedPaymentForAction.amount,
      method: selectedPaymentForAction.method,
      note: 'Payment completed',
      recordedAt: new Date().toISOString()
    };
    
    const updatedPayment = {
      ...selectedPaymentForAction,
      status: 'COMPLETED' as const,
      completedAt: new Date().toISOString(),
      paymentHistory: selectedPaymentForAction.paymentHistory 
        ? [...selectedPaymentForAction.paymentHistory, historyEntry]
        : [historyEntry]
    };
    
    // Update payment status
    setPayments(payments.map(p => p.id === selectedPaymentForAction.id ? updatedPayment : p));
    
    // Update invoice status to PAID
    setInvoices(invoices.map(inv => 
      inv.id === selectedPaymentForAction.invoiceId ? { ...inv, status: WorkflowStatus.PAID } : inv
    ));
    
    setShowCompleteModal(false);
    setSelectedPaymentForAction(null);
  };

  // Cancel a pending payment - Open confirmation modal
  const handleCancelPayment = (payment: Payment) => {
    if (payment.status !== 'PENDING') return;
    setSelectedPaymentForAction(payment);
    setShowCancelModal(true);
  };
  
  // Confirm cancel payment
  const confirmCancelPayment = () => {
    if (!selectedPaymentForAction) return;
    setPayments(payments.map(p => 
      p.id === selectedPaymentForAction.id ? { ...p, status: 'CANCELLED' as const } : p
    ));
    setShowCancelModal(false);
    setSelectedPaymentForAction(null);
  };

  // Delete a payment - Open confirmation modal
  const handleDeletePayment = (payment: Payment) => {
    setSelectedPaymentForAction(payment);
    setShowDeleteModal(true);
  };
  
  // Confirm delete payment
  const confirmDeletePayment = async () => {
    if (!selectedPaymentForAction) return;
    
    try {
      // Delete from database
      await paymentsAPI.delete(selectedPaymentForAction.id);
      console.log('✅ Payment deleted from database:', selectedPaymentForAction.reference);
      
      // Remove payment from list
      setPayments(payments.filter(p => p.id !== selectedPaymentForAction.id));
      
      // Update invoice status if needed (back to VALIDATED if payment is deleted)
      const inv = tenantInvoices.find(i => i.id === selectedPaymentForAction.invoiceId);
      if (inv && inv.status === WorkflowStatus.PAID) {
        await invoicesAPI.update(inv.id, { status: WorkflowStatus.VALIDATED });
        console.log('✅ Invoice status updated to VALIDATED:', inv.reference);
        setInvoices(invoices.map(i => 
          i.id === selectedPaymentForAction.invoiceId ? { ...i, status: WorkflowStatus.VALIDATED } : i
        ));
      }
      
      setShowDeleteModal(false);
      setSelectedPaymentForAction(null);
    } catch (error) {
      console.error('❌ Failed to delete payment:', error);
      window.alert('Erreur lors de la suppression du paiement. Veuillez réessayer.');
    }
  };

  // --- HELPERS FOR INVOICE PAYMENT AMOUNTS ---
  // Sum of COMPLETED payments for a given invoice
  const getInvoicePaidAmount = (invoiceId: string) => {
    return payments
      .filter(p => p.invoiceId === invoiceId && p.status === 'COMPLETED')
      .reduce((s, p) => s + (p.amount || 0), 0);
  };

  // Remaining amount to be paid for an invoice (based on completed payments)
  const getInvoiceRemaining = (invoiceId: string) => {
    const inv = tenantInvoices.find(i => i.id === invoiceId);
    if (!inv) return 0;
    const paid = getInvoicePaidAmount(invoiceId);
    return Math.max(0, inv.total - paid);
  };

  // Get display status for a payment - Use backend status directly with simple validation
  const getPaymentDisplayStatus = (payment: Payment): 'PENDING' | 'PARTIAL' | 'COMPLETED' | 'CANCELLED' => {
    if (payment.status === 'CANCELLED') return 'CANCELLED';
    
    // Get invoice to validate status
    const inv = tenantInvoices.find(i => i.id === payment.invoiceId);
    if (!inv) return payment.status as any;
    
    // Simple status logic based on amount vs total
    if (payment.amount === 0) return 'PENDING';
    if (payment.amount >= inv.total) return 'COMPLETED';
    return 'PARTIAL';
  };

  // Apply filters on tenant-filtered data
  const filteredPayments = tenantPayments.filter(p => {
      // Filter by type (INCOMING/OUTGOING)
      if (p.type !== activeTab) return false;
      
      // Filter by display status (not DB status)
      if (statusFilter !== 'ALL') {
        const displayStatus = getPaymentDisplayStatus(p);
        if (displayStatus !== statusFilter) return false;
      }
      
      // Filter by search term
      if (searchTerm && !(
          p.partnerName.toLowerCase().includes(searchTerm.toLowerCase()) || 
          p.invoiceReference.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.reference.toLowerCase().includes(searchTerm.toLowerCase())
      )) return false;
      
      // Filter by Date Range
      if (startDate) {
        if (p.date < startDate) return false;
      }
      if (endDate) {
        if (p.date > endDate) return false;
      }
      
      return true;
  });

  // Compute Stats for Current View - Group by currency
  const statsByCurrency = filteredPayments.reduce((acc, curr) => {
      // Count all paid amounts (COMPLETED or PARTIAL, exclude PENDING with amount=0)
      const displayStatus = getPaymentDisplayStatus(curr);
      if (displayStatus === 'COMPLETED' || displayStatus === 'PARTIAL') {
        const currency = curr.currency;
        acc[currency] = (acc[currency] || 0) + curr.amount;
      }
      return acc;
  }, {} as Record<Currency, number>);

  // Count partial and complete payments using display status
  const partialPayments = filteredPayments.filter(p => {
    const displayStatus = getPaymentDisplayStatus(p);
    return displayStatus === 'PARTIAL';
  });

  const completePayments = filteredPayments.filter(p => {
    const displayStatus = getPaymentDisplayStatus(p);
    return displayStatus === 'COMPLETED';
  });

  // Count pending payments (display status = PENDING) and total pending amount by currency
  const pendingPayments = filteredPayments.filter(p => {
    const displayStatus = getPaymentDisplayStatus(p);
    return displayStatus === 'PENDING';
  });
  
  const totalPendingByCurrency = pendingPayments.reduce((acc, p) => {
    const inv = tenantInvoices.find(i => i.id === p.invoiceId);
    if (!inv) return acc;
    // For PENDING payments, the pending amount is the full invoice total (since amount = 0)
    const currency = inv.currency;
    acc[currency] = (acc[currency] || 0) + inv.total;
    return acc;
  }, {} as Record<Currency, number>);

  // Calculate total remaining amount from partially paid invoices by currency
  const totalRemainingByCurrency = partialPayments.reduce((acc, p) => {
    const inv = tenantInvoices.find(i => i.id === p.invoiceId);
    if (!inv) return acc;
    const remaining = inv.total - p.amount; // Direct calculation
    const currency = inv.currency;
    acc[currency] = (acc[currency] || 0) + remaining;
    return acc;
  }, {} as Record<Currency, number>);

  // Calculate TOTAL amount to pay/receive: PENDING (full amount) + PARTIAL (remaining amount)
  const totalToPayByCurrency = {} as Record<Currency, number>;
  
  // Add pending amounts (full invoice total since nothing paid yet)
  pendingPayments.forEach(p => {
    const inv = tenantInvoices.find(i => i.id === p.invoiceId);
    if (inv) {
      totalToPayByCurrency[inv.currency] = (totalToPayByCurrency[inv.currency] || 0) + inv.total;
    }
  });
  
  // Add remaining amounts from partial payments
  partialPayments.forEach(p => {
    const inv = tenantInvoices.find(i => i.id === p.invoiceId);
    if (inv) {
      const remaining = inv.total - p.amount;
      totalToPayByCurrency[inv.currency] = (totalToPayByCurrency[inv.currency] || 0) + remaining;
    }
  });

  // Quick add payment for an invoice - Open modal instead of prompt
  const handleAddPaymentForInvoice = (invoiceId: string) => {
    const inv = tenantInvoices.find(i => i.id === invoiceId);
    if (!inv) {
      window.alert('Invoice not found');
      return;
    }

    // Get existing payment to calculate TRUE remaining
    const existingPayment = tenantPayments.find(p => p.invoiceId === invoiceId);
    const currentlyPaid = existingPayment ? existingPayment.amount : 0;
    const remaining = inv.total - currentlyPaid;
    
    // Note: Don't block here - let confirmAddPayment handle validation
    // This allows the modal to open and show proper error messages

    // Open modal with invoice context
    setAddModalInvoiceId(invoiceId);
    setAddPaymentAmount(remaining > 0 ? String(remaining) : '0');
    setAddPaymentMethod('BANK_TRANSFER');
    setShowAddModal(true);
  };
  
  // Confirm add payment
  const confirmAddPayment = async () => {
    const inv = tenantInvoices.find(i => i.id === addModalInvoiceId);
    if (!inv) return;

    const amount = parseFloat(addPaymentAmount);
    
    if (isNaN(amount) || amount <= 0) {
      window.alert('Invalid amount. Please enter a positive number.');
      return;
    }

    // Find existing payment for this invoice
    const existingPayment = tenantPayments.find(p => p.invoiceId === addModalInvoiceId);
    
    // Calculate TRUE remaining: invoice total - current payment amount (if exists)
    const currentlyPaid = existingPayment ? existingPayment.amount : 0;
    const remaining = inv.total - currentlyPaid;
    
    if (remaining <= 0) {
      window.alert(`This invoice is already fully paid.\nInvoice total: ${formatCurrency(inv.total, inv.currency)}\nAlready paid: ${formatCurrency(currentlyPaid, inv.currency)}`);
      return;
    }
    
    if (amount > remaining) {
      window.alert(`Amount exceeds remaining balance.\nInvoice total: ${formatCurrency(inv.total, inv.currency)}\nAlready paid: ${formatCurrency(currentlyPaid, inv.currency)}\nRemaining: ${formatCurrency(remaining, inv.currency)}\nYou entered: ${formatCurrency(amount, inv.currency)}`);
      return;
    }
    
    const historyEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      date: new Date().toISOString().split('T')[0],
      amount,
      method: addPaymentMethod as any,
      note: 'Partial payment added',
      recordedAt: new Date().toISOString()
    };

    try {
      if (existingPayment) {
        // Update existing payment - add to history and increase total amount
        const newTotalAmount = existingPayment.amount + amount;
        const updatedPayment = {
          ...existingPayment,
          amount: newTotalAmount,
          method: addPaymentMethod as any, // Update to latest method
          date: new Date().toISOString().split('T')[0], // Update date
          completedAt: new Date().toISOString(),
          paymentHistory: [...(existingPayment.paymentHistory || []), historyEntry]
        };
        
        // Save to database
        await paymentsAPI.update(existingPayment.id, updatedPayment);
        console.log('✅ Payment updated in database:', existingPayment.reference);
        
        setPayments(payments.map(p => p.id === existingPayment.id ? updatedPayment : p));
        
        // If fully paid after this payment, mark invoice as PAID
        if (newTotalAmount >= inv.total) {
          await invoicesAPI.update(inv.id, { status: WorkflowStatus.PAID });
          console.log('✅ Invoice marked as PAID:', inv.reference);
          setInvoices(invoices.map(i => i.id === inv.id ? { ...i, status: WorkflowStatus.PAID } : i));
        }
      } else {
        // Create new payment with first history entry
        const newPayment: Payment = {
          id: `pay-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          reference: generateDocumentNumber('payments', 'PAY'), // 🔢 Sequential numbering
          invoiceId: inv.id,
          invoiceReference: inv.reference,
          partnerName: inv.partnerName,
          date: new Date().toISOString().split('T')[0],
          amount,
          currency: inv.currency,
          method: addPaymentMethod as any,
          type: inv.type === 'ORDER' ? 'OUTGOING' : 'INCOMING',
          status: 'COMPLETED',
          note: 'Payment tracking',
          tenantId: inv.tenantId,
          createdAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          paymentHistory: [historyEntry]
        };
        
        // Save to database
        await paymentsAPI.create(newPayment);
        console.log('✅ Payment created in database:', newPayment.reference);
        
        setPayments([newPayment, ...payments]);
        
        // If fully paid after this payment, mark invoice as PAID
        if (amount >= inv.total) {
          await invoicesAPI.update(inv.id, { status: WorkflowStatus.PAID });
          console.log('✅ Invoice marked as PAID:', inv.reference);
          setInvoices(invoices.map(i => i.id === inv.id ? { ...i, status: WorkflowStatus.PAID } : i));
        }
      }

      setShowAddModal(false);
      setAddModalInvoiceId('');
      setAddPaymentAmount('');
    } catch (error) {
      console.error('❌ Failed to save payment:', error);
      window.alert('Erreur lors de la sauvegarde du paiement. Veuillez réessayer.');
    }
  };

  // Export to Excel (.xlsx)
  const exportToCSV = async () => {
    const XLSX = await loadXLSX();
    const rows = filteredPayments.map(p => {
      const inv = tenantInvoices.find(i => i.id === p.invoiceId);
      return {
        Date: p.date,
        Reference: p.reference,
        Partner: p.partnerName,
        Invoice: p.invoiceReference,
        Amount: p.amount,
        InvoiceTotal: inv ? inv.total : '',
        Currency: p.currency,
        Method: p.method,
        Status: getPaymentDisplayStatus(p),
        Type: p.type,
        Note: p.note || ''
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payments');
    const fileName = `payments_${activeTab.toLowerCase()}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  // --- RENDER ---

  // --- RENDER ---

  return (
    <div className="space-y-6">
       <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('payments.title')}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t('payments.subtitle', 'Track incoming revenue and outgoing expenses. Payments are automatically created from validated invoices & orders.')}
          </p>
        </div>
      </div>

       {/* TABS */}
       <div className="flex justify-between items-center border-b border-gray-200 dark:border-gray-700">
            <div className="flex">
                <button 
                    onClick={() => setActiveTab('INCOMING')}
                    className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium text-sm transition-colors ${
                        activeTab === 'INCOMING' 
                        ? 'border-green-600 text-green-600' 
                        : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                >
                    <ArrowDownRight size={18} /> {t('payments.incoming', 'Incoming (Invoices)')}
                </button>
                <button 
                    onClick={() => setActiveTab('OUTGOING')}
                    className={`flex items-center gap-2 px-6 py-3 border-b-2 font-medium text-sm transition-colors ${
                        activeTab === 'OUTGOING' 
                        ? 'border-orange-600 text-orange-600' 
                        : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                >
                    <ArrowUpRight size={18} /> {t('payments.outgoing', 'Outgoing (Orders)')}
                </button>
            </div>
            
            {/* Export CSV Button */}
            <button
                onClick={exportToCSV}
                disabled={filteredPayments.length === 0}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors mr-4 ${
                    filteredPayments.length === 0
                    ? 'bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed'
                    : activeTab === 'INCOMING'
                    ? 'bg-green-600 hover:bg-green-700 text-white'
                    : 'bg-orange-600 hover:bg-orange-700 text-white'
                }`}
                title={`Export ${activeTab === 'INCOMING' ? 'Invoice' : 'Order'} Payments to Excel`}
            >
                <ExcelIcon size={16} />
                Export Excel
            </button>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div className="flex-1">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Total {activeTab === 'INCOMING' ? 'Received' : 'Paid'}</p>
                    {Object.keys(statsByCurrency).length > 0 ? (
                      <div className="space-y-1">
                        {(Object.entries(statsByCurrency) as [Currency, number][]).map(([currency, amount]) => (
                          <div key={currency} className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-bold text-gray-900 dark:text-white">
                              {formatCurrency(amount, currency)}
                            </h3>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <h3 className="text-2xl font-bold text-gray-400 dark:text-gray-500">$0</h3>
                    )}
                </div>
                <div className={`p-3 rounded-lg ${activeTab === 'INCOMING' ? 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400' : 'bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400'}`}>
                    {activeTab === 'INCOMING' ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                </div>
            </div>
            
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Paiements Partiels</p>
                    <h3 className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">{partialPayments.length}</h3>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      {activeTab === 'INCOMING' ? 'Factures non soldées' : 'Commandes non soldées'}
                    </p>
                </div>
                <div className="p-3 rounded-lg bg-yellow-50 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400">
                    <CreditCard size={24} />
                </div>
            </div>
            
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Paiements Complets</p>
                    <h3 className="text-2xl font-bold text-green-600 dark:text-green-400">{completePayments.length}</h3>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      {activeTab === 'INCOMING' ? 'Factures soldées' : 'Commandes soldées'}
                    </p>
                </div>
                <div className="p-3 rounded-lg bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400">
                    <CheckCircle size={24} />
                </div>
            </div>
            
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Paiements en Attente</p>
                    <h3 className="text-2xl font-bold text-blue-600 dark:text-blue-400">{pendingPayments.length}</h3>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">À compléter</p>
                </div>
                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                    <Calendar size={24} />
                </div>
            </div>
            
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div className="flex-1">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">
                      {activeTab === 'INCOMING' ? 'Montant à Recevoir' : 'Montant à Payer'}
                    </p>
                    {Object.keys(totalToPayByCurrency).length > 0 ? (
                      <div className="space-y-1">
                        {(Object.entries(totalToPayByCurrency) as [Currency, number][]).map(([currency, amount]) => (
                          <div key={currency} className="flex items-baseline gap-2">
                            <h3 className="text-xl font-bold text-purple-600 dark:text-purple-400">
                              {formatCurrency(amount, currency)}
                            </h3>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <h3 className="text-2xl font-bold text-gray-400 dark:text-gray-500">$0</h3>
                    )}
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      {activeTab === 'INCOMING' ? 'Commandes en attente + partielles' : 'Commandes en attente + partielles'}
                    </p>
                </div>
                <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                    <FileText size={24} />
                </div>
            </div>
            
            <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div className="flex-1">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">
                      {activeTab === 'INCOMING' ? 'Restant à Recevoir' : 'Restant à Payer'}
                    </p>
                    {Object.keys(totalRemainingByCurrency).length > 0 ? (
                      <div className="space-y-1">
                        {(Object.entries(totalRemainingByCurrency) as [Currency, number][]).map(([currency, amount]) => (
                          <div key={currency} className="flex items-baseline gap-2">
                            <h3 className="text-xl font-bold text-orange-600 dark:text-orange-400">
                              {formatCurrency(amount, currency)}
                            </h3>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <h3 className="text-2xl font-bold text-gray-400 dark:text-gray-500">$0</h3>
                    )}
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      {activeTab === 'INCOMING' ? 'Factures partielles' : 'Commandes partielles'}
                    </p>
                </div>
                <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400">
                    <TrendingDown size={24} />
                </div>
            </div>
        </div>

       <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
         {/* Toolbar */}
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex flex-col md:flex-row gap-4 justify-between bg-gray-50 dark:bg-gray-900/50">
           <div className="relative flex-1 max-w-md">
             <input 
               type="text" 
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               placeholder={`Search ${activeTab === 'INCOMING' ? 'client' : 'supplier'} or reference...`} 
               className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
             />
             <Filter className="absolute left-3 top-2.5 text-gray-400" size={18} />
           </div>
           
           <div className="flex gap-2 flex-wrap">
             <select 
               value={statusFilter}
               onChange={(e) => setStatusFilter(e.target.value as any)}
               className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 dark:text-white text-sm"
             >
               <option value="ALL">All Status</option>
               <option value="PENDING">⏳ Pending</option>
               <option value="PARTIAL">🔵 Partial</option>
               <option value="COMPLETED">✅ Completed</option>
               <option value="CANCELLED">❌ Cancelled</option>
             </select>
             
             <input
               type="date"
               value={startDate}
               onChange={(e) => setStartDate(e.target.value)}
               placeholder="Start Date"
               className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 dark:text-white text-sm"
             />
             
             <input
               type="date"
               value={endDate}
               onChange={(e) => setEndDate(e.target.value)}
               placeholder="End Date"
               className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 dark:text-white text-sm"
             />
           </div>
        </div>

        {/* List */}
        <div className="overflow-x-auto">
             <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-xs uppercase font-semibold tracking-wider border-b border-gray-100 dark:border-gray-700">
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Reference</th>
                        <th className="px-6 py-4">{activeTab === 'INCOMING' ? 'Client' : 'Supplier'}</th>
                        <th className="px-6 py-4">Document</th>
                        <th className="px-6 py-4">Method</th>
                        <th className="px-6 py-4 text-right">Amount</th>
                        <th className="px-6 py-4">Status</th>
                        <th className="px-6 py-4">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {filteredPayments.map(pay => (
                        <tr key={pay.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                            <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                                <div className="flex items-center gap-2">
                                    <Calendar size={14} /> {pay.date}
                                </div>
                            </td>
                            <td className="px-6 py-4 font-mono text-xs text-gray-600 dark:text-gray-300">{pay.reference}</td>
                            <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{pay.partnerName}</td>
                            <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                <FileText size={14}/> {pay.invoiceReference}
                            </td>
                            <td className="px-6 py-4 text-xs text-gray-500 dark:text-gray-400">{pay.method.replace('_', ' ')}</td>
                            <td className="px-6 py-4 text-right">
                                {(() => {
                                    const inv = tenantInvoices.find(i => i.id === pay.invoiceId);
                                    if (!inv) {
                                        return <div className="font-bold text-gray-900 dark:text-white">{formatCurrency(pay.amount, pay.currency)}</div>;
                                    }
                                    return (
                                        <div>
                                            {pay.amount === 0 ? (
                                                <>
                                                    <div className="font-bold text-gray-500 dark:text-gray-400 italic">No payment yet</div>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400">Total: {formatCurrency(inv.total, inv.currency)}</div>
                                                </>
                                            ) : (
                                                <>
                                                    <div className="font-bold text-gray-900 dark:text-white">{formatCurrency(pay.amount, pay.currency)}</div>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400">sur {formatCurrency(inv.total, inv.currency)}</div>
                                                </>
                                            )}
                                        </div>
                                    );
                                })()}
                            </td>
                            <td className="px-6 py-4">
                                {(() => {
                                    const displayStatus = getPaymentDisplayStatus(pay);
                                    return (
                                        <span className={`px-2 py-1 rounded text-xs font-bold ${
                                            displayStatus === 'PENDING' 
                                            ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' 
                                            : displayStatus === 'PARTIAL'
                                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                                            : displayStatus === 'COMPLETED'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                        }`}>
                                            {displayStatus === 'PENDING' ? '⏳ Pending' 
                                             : displayStatus === 'PARTIAL' ? '🔵 Partial' 
                                             : displayStatus === 'COMPLETED' ? '✅ Completed' 
                                             : '❌ Cancelled'}
                                        </span>
                                    );
                                })()}
                            </td>
                            <td className="px-6 py-4">
                                <div className="flex gap-2">
                                  {/* Add Payment button - disabled if invoice fully paid, but always enabled for PENDING with amount=0 */}
                                  {(() => {
                                    const inv = invoices.find(i => i.id === pay.invoiceId);
                                    if (!inv) return null;
                                    const remaining = inv.total - pay.amount;
                                    // Always allow adding payment if PENDING with 0 amount, or if there's remaining balance
                                    const isFullyPaid = remaining <= 0 && !(pay.status === 'PENDING' && pay.amount === 0);
                                    return (
                                      <button 
                                        onClick={() => handleAddPaymentForInvoice(pay.invoiceId)}
                                        disabled={isFullyPaid}
                                        className={`text-sm font-medium ${
                                          isFullyPaid 
                                            ? 'text-gray-300 cursor-not-allowed' 
                                            : 'text-blue-600 hover:text-blue-700'
                                        }`}
                                        title={isFullyPaid ? 'Invoice fully paid' : 'Add a payment'}
                                      >
                                        <Plus size={18} />
                                      </button>
                                    );
                                  })()}
                                  {/* History button - show if payment has history */}
                                  {pay.paymentHistory && pay.paymentHistory.length > 0 && (
                                    <button 
                                      onClick={() => {
                                        setSelectedPaymentForAction(pay);
                                        setShowHistoryModal(true);
                                      }}
                                      className="text-purple-600 hover:text-purple-700 text-sm font-medium"
                                      title="View payment history"
                                    >
                                      <History size={18} />
                                    </button>
                                  )}
                                  {/* Delete button - always available */}
                                  <button 
                                    onClick={() => handleDeletePayment(pay)}
                                    className="text-red-600 hover:text-red-700 text-sm font-medium"
                                    title="Delete payment"
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                     {filteredPayments.length === 0 && (
                        <tr>
                            <td colSpan={8} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                                No {activeTab === 'INCOMING' ? 'incoming' : 'outgoing'} payments found.
                            </td>
                        </tr>
                    )}
                </tbody>
             </table>
        </div>
       </div>

      {/* Complete Payment Confirmation Modal */}
      {showCompleteModal && selectedPaymentForAction && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
          onClick={() => setShowCompleteModal(false)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full p-6 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-green-100 dark:bg-green-900/30 p-3 rounded-full">
                <CheckCircle className="text-green-600 dark:text-green-400" size={24} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Compléter le paiement
              </h3>
            </div>
            
            <div className="mb-6 space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <p>Êtes-vous sûr de vouloir compléter ce paiement ?</p>
              <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-1">
                <p><span className="font-semibold">Référence:</span> {selectedPaymentForAction.reference}</p>
                <p><span className="font-semibold">Partenaire:</span> {selectedPaymentForAction.partnerName}</p>
                <p><span className="font-semibold">Montant:</span> {formatCurrency(selectedPaymentForAction.amount, selectedPaymentForAction.currency)}</p>
              </div>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={confirmCompletePayment}
                className="flex-1 px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
              >
                Oui, compléter
              </button>
              <button
                onClick={() => setShowCompleteModal(false)}
                className="flex-1 px-6 py-2.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white rounded-lg font-medium transition-colors"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Payment Confirmation Modal */}
      {showCancelModal && selectedPaymentForAction && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
          onClick={() => setShowCancelModal(false)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full p-6 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-red-100 dark:bg-red-900/30 p-3 rounded-full">
                <XCircle className="text-red-600 dark:text-red-400" size={24} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Annuler le paiement
              </h3>
            </div>
            
            <div className="mb-6 space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <p>Êtes-vous sûr de vouloir annuler ce paiement ?</p>
              <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-1">
                <p><span className="font-semibold">Référence:</span> {selectedPaymentForAction.reference}</p>
                <p><span className="font-semibold">Partenaire:</span> {selectedPaymentForAction.partnerName}</p>
                <p><span className="font-semibold">Montant:</span> {formatCurrency(selectedPaymentForAction.amount, selectedPaymentForAction.currency)}</p>
              </div>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={confirmCancelPayment}
                className="flex-1 px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
              >
                Oui, annuler
              </button>
              <button
                onClick={() => setShowCancelModal(false)}
                className="flex-1 px-6 py-2.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white rounded-lg font-medium transition-colors"
              >
                Non
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Payment Modal */}
      {showAddModal && addModalInvoiceId && (() => {
        const inv = invoices.find(i => i.id === addModalInvoiceId);
        if (!inv) return null;
        
        // Get existing payment for this invoice (should be only one)
        const existingPayment = payments.find(p => p.invoiceId === addModalInvoiceId);
        const currentlyPaid = existingPayment ? existingPayment.amount : 0;
        const remaining = inv.total - currentlyPaid;
        
        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
            onClick={() => setShowAddModal(false)}
          >
            <div 
              className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full p-6 transform transition-all"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="bg-blue-100 dark:bg-blue-900/30 p-3 rounded-full">
                  <Plus className="text-blue-600 dark:text-blue-400" size={24} />
                </div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                  Ajouter un paiement
                </h3>
              </div>
              
              <div className="mb-6 space-y-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg space-y-1 text-sm">
                  <p><span className="font-semibold text-gray-900 dark:text-white">Document:</span> <span className="text-gray-700 dark:text-gray-300">{inv.reference}</span></p>
                  <p><span className="font-semibold text-gray-900 dark:text-white">Partenaire:</span> <span className="text-gray-700 dark:text-gray-300">{inv.partnerName}</span></p>
                  <p><span className="font-semibold text-gray-900 dark:text-white">Total facturé:</span> <span className="text-gray-700 dark:text-gray-300">{formatCurrency(inv.total, inv.currency)}</span></p>
                  <p><span className="font-semibold text-gray-900 dark:text-white">Déjà payé:</span> <span className="text-gray-700 dark:text-gray-300">{formatCurrency(currentlyPaid, inv.currency)}</span></p>
                  <p className="text-lg pt-2 border-t border-blue-200 dark:border-blue-800">
                    <span className="font-bold text-blue-700 dark:text-blue-300">Restant à payer:</span> 
                    <span className="font-bold text-blue-700 dark:text-blue-300 ml-2">{formatCurrency(remaining, inv.currency)}</span>
                  </p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Montant du paiement
                  </label>
                  <input
                    type="number"
                    value={addPaymentAmount}
                    onChange={(e) => setAddPaymentAmount(e.target.value)}
                    min="0.01"
                    max={remaining}
                    step="0.01"
                    className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    placeholder={`Max: ${remaining}`}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Méthode de paiement
                  </label>
                  <select
                    value={addPaymentMethod}
                    onChange={(e) => setAddPaymentMethod(e.target.value)}
                    className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="BANK_TRANSFER">Virement bancaire</option>
                    <option value="CASH">Espèces</option>
                    <option value="MOBILE_MONEY">Mobile Money</option>
                    <option value="CARD">Carte bancaire</option>
                    <option value="CHECK">Chèque</option>
                  </select>
                </div>
              </div>
              
              <div className="flex gap-3">
                <button
                  onClick={confirmAddPayment}
                  className="flex-1 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  Ajouter le paiement
                </button>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 px-6 py-2.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white rounded-lg font-medium transition-colors"
                >
                  Annuler
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Payment History Modal */}
      {showHistoryModal && selectedPaymentForAction && selectedPaymentForAction.paymentHistory && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
          onClick={() => setShowHistoryModal(false)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full p-6 transform transition-all max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-purple-100 dark:bg-purple-900/30 p-3 rounded-full">
                <History className="text-purple-600 dark:text-purple-400" size={24} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                  Historique des paiements
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {selectedPaymentForAction.invoiceReference} - {selectedPaymentForAction.partnerName}
                </p>
              </div>
            </div>
            
            <div className="mb-4 p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-600 dark:text-gray-400">Total payé</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">
                    {formatCurrency(selectedPaymentForAction.amount, selectedPaymentForAction.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-600 dark:text-gray-400">Nombre de paiements</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">
                    {selectedPaymentForAction.paymentHistory.length}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-semibold text-gray-700 dark:text-gray-300">Détail des paiements :</h4>
              {selectedPaymentForAction.paymentHistory.map((entry, index) => (
                <div 
                  key={entry.id} 
                  className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600"
                >
                  <div className="flex items-center gap-4">
                    <div className="bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {formatCurrency(entry.amount, selectedPaymentForAction.currency)}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {entry.method.replace('_', ' ')} · {entry.date}
                      </p>
                      {entry.note && (
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 italic">
                          {entry.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-xs text-gray-400 dark:text-gray-500">
                    {new Date(entry.recordedAt).toLocaleString('fr-FR')}
                  </div>
                </div>
              ))}
            </div>
            
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-6 py-2.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white rounded-lg font-medium transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Payment Confirmation Modal */}
      {showDeleteModal && selectedPaymentForAction && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4"
          onClick={() => setShowDeleteModal(false)}
        >
          <div 
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-lg w-full p-6 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="bg-red-100 dark:bg-red-900/30 p-3 rounded-full">
                <Trash2 className="text-red-600 dark:text-red-400" size={24} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Supprimer le paiement
              </h3>
            </div>
            
            <div className="mb-6 space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <p className="font-semibold text-red-600 dark:text-red-400">
                ⚠️ Attention : Cette action est irréversible !
              </p>
              <p>Êtes-vous sûr de vouloir supprimer ce paiement ?</p>
              <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-1">
                <p><span className="font-semibold">Référence:</span> {selectedPaymentForAction.reference}</p>
                <p><span className="font-semibold">Document:</span> {selectedPaymentForAction.invoiceReference}</p>
                <p><span className="font-semibold">Partenaire:</span> {selectedPaymentForAction.partnerName}</p>
                <p><span className="font-semibold">Montant:</span> {formatCurrency(selectedPaymentForAction.amount, selectedPaymentForAction.currency)}</p>
                {selectedPaymentForAction.paymentHistory && selectedPaymentForAction.paymentHistory.length > 1 && (
                  <p className="text-orange-600 dark:text-orange-400 font-semibold mt-2">
                    ⚠️ Ce paiement contient {selectedPaymentForAction.paymentHistory.length} entrées d'historique qui seront également supprimées.
                  </p>
                )}
              </div>
              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400 italic">
                Note : Si la facture était marquée comme PAYÉE, elle reviendra au statut VALIDÉE.
              </p>
            </div>
            
            <div className="flex gap-3">
              <button
                onClick={confirmDeletePayment}
                className="flex-1 px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
              >
                Oui, supprimer
              </button>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 px-6 py-2.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-900 dark:text-white rounded-lg font-medium transition-colors"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
