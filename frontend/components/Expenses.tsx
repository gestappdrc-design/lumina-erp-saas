
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Expense, Currency, WorkflowStatus, ApprovalNotification } from '../types';
import { useData } from '../DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { ExcelIcon } from './icons/ExcelIcon';
import * as XLSX from 'xlsx';
import { expensesAPI, workflowAPI } from '../services/api';
import { notificationsAPI } from '../api/notifications';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { 
  Plus, Search, Edit2, Trash2, ArrowLeft, Save, 
  Wallet, Filter, Tag, Calendar, Receipt, DollarSign,
  Download, CheckCircle, X, Send, Clock, Eye,
  FileText, AlertTriangle, History, RefreshCw
} from 'lucide-react';

export const ExpensesModule: React.FC = () => {
  const { t } = useLanguage();
  const { 
    expenses, setExpenses, getFilteredExpenses, activeTenantId, 
    loadExpensesFromAPI, approvalNotifications, setApprovalNotifications,
    workflowSettings, loadNotificationsFromAPI
  } = useData();
  const { currentUser, hasPermission } = useTenantAuth();
  
  // 🔒 Permission flags for Agent role restrictions
  const isAdmin = currentUser?.role === 'Admin' || currentUser?.role === 'ROOT_ADMIN' || currentUser?.role === 'ADMIN';
  const canEdit = isAdmin || hasPermission('expenses.edit');
  const canDelete = isAdmin || hasPermission('expenses.delete');
  const canApprove = isAdmin || hasPermission('expenses.approve');
  const isAgent = !canApprove && !canEdit && !canDelete; // Agent = view + create only
  
  // 🔒 Get tenant-filtered expenses
  const tenantExpenses = getFilteredExpenses();
  
  const [view, setView] = useState<'LIST' | 'FORM' | 'DETAIL'>('LIST');
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  
  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  // Approval State
  const [showRejectionModal, setShowRejectionModal] = useState(false);
  const [rejectionNote, setRejectionNote] = useState('');
  const [approvalHistory, setApprovalHistory] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Toast notification state
  const [showToast, setShowToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' | 'info' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' | 'warning' | 'info' = 'success') => {
    setShowToast({ message, type });
    setTimeout(() => setShowToast(null), 4000);
  };

  const location = useLocation();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const selectedExpenseRef = useRef<Expense | null>(null);

  // Keep ref in sync with selectedExpense
  useEffect(() => {
    selectedExpenseRef.current = selectedExpense;
  }, [selectedExpense]);

  // 🔄 Load expenses from API on mount
  useEffect(() => {
    loadExpensesFromAPI();
  }, []);

  // 🔄 Auto-refresh polling every 5 seconds (only on LIST view, paused on modals)
  useEffect(() => {
    // Only poll when in LIST view and no modal is open
    if (view !== 'LIST' || showRejectionModal || showDeleteModal) return;

    const interval = setInterval(async () => {
      try {
        await loadExpensesFromAPI();
        await loadNotificationsFromAPI();
      } catch (e) { /* silent fail on polling */ }
    }, 5000);
    return () => clearInterval(interval);
  }, [view, showRejectionModal, showDeleteModal]);

  // 🔄 Manual refresh
  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadExpensesFromAPI();
      await loadNotificationsFromAPI();
      if (selectedExpense) {
        const refreshed = await expensesAPI.getById(selectedExpense.id);
        const data = refreshed.data?.expense || refreshed.data;
        setSelectedExpense(data);
        await loadApprovalHistory(selectedExpense.id);
      }
    } catch (e) { /* ignore */ }
    setIsRefreshing(false);
  };

  // Handle navigation from notification (opening specific expense)
  useEffect(() => {
    if (location.state && (location.state as any).openExpenseId) {
      const expenseId = (location.state as any).openExpenseId;
      const expense = tenantExpenses.find(e => e.id === expenseId);
      if (expense) {
        handleViewDetail(expense);
        // Clear the location state to prevent re-opening on refresh
        window.history.replaceState({}, document.title);
      }
    }
  }, [location.state, tenantExpenses]);

  // Escape key handler for modal
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showDeleteModal) {
        cancelDelete();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showDeleteModal]);

  const emptyExpense: Expense = {
    id: '',
    date: new Date().toISOString().split('T')[0],
    category: '',
    description: '',
    amount: 0,
    currency: 'USD',
    paymentMethod: 'CASH',
    status: 'DRAFT',
    vendor: ''
  };

  const [formData, setFormData] = useState<Expense>(emptyExpense);

  // Status badge component
  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
      'DRAFT': { label: 'Brouillon', color: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600', icon: <Edit2 size={12} /> },
      'PENDING_APPROVAL': { label: 'En attente', color: 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-700', icon: <Clock size={12} /> },
      'VALIDATED': { label: 'Validée', color: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700', icon: <CheckCircle size={12} /> },
      'REJECTED': { label: 'Rejetée', color: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-700', icon: <X size={12} /> },
      'CANCELLED': { label: 'Annulée', color: 'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:border-gray-600', icon: <X size={12} /> },
    };
    const config = statusConfig[status] || statusConfig['DRAFT'];
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${config.color}`}>
        {config.icon} {config.label}
      </span>
    );
  };

  // Check if current user can approve an expense
  const canUserApproveExpense = (expense: Expense): boolean => {
    if (!currentUser) return false;
    const notification = approvalNotifications.find(
      n => (n.expenseId === expense.id || n.entityType === 'EXPENSE') && n.assignedToUserId === currentUser.id
    );
    return !!notification;
  };

  // Submit expense for approval
  const handleSubmitForApproval = async (expense: Expense) => {
    try {
      // Prevent double submission
      if (expense.status === 'PENDING_APPROVAL') {
        showNotification('Cette dépense est déjà en attente d\'approbation.', 'warning');
        return;
      }

      // Check if expense rules exist
      const expenseRules = workflowSettings.expenseRules || [];
      
      if (expenseRules.length === 0) {
        // No rules = auto-validate
        await expensesAPI.update(expense.id, { status: 'VALIDATED' });
        await loadExpensesFromAPI();
        const refreshed0 = await expensesAPI.getById(expense.id);
        setSelectedExpense(refreshed0.data?.expense || refreshed0.data);
        return;
      }

      // Find matching rules (amount >= threshold)
      const matchingRules = expenseRules
        .filter(r => expense.amount >= (r.threshold || 0))
        .sort((a, b) => (a.level || 1) - (b.level || 1));

      if (matchingRules.length === 0) {
        // No matching rules = auto-validate
        await expensesAPI.update(expense.id, { status: 'VALIDATED' });
        await loadExpensesFromAPI();
        const refreshed1 = await expensesAPI.getById(expense.id);
        setSelectedExpense(refreshed1.data?.expense || refreshed1.data);
        showNotification('✅ Dépense auto-validée (aucune règle applicable)', 'success');
        return;
      }

      // Update expense status to PENDING_APPROVAL and reset approval level
      await expensesAPI.update(expense.id, { 
        status: 'PENDING_APPROVAL',
        current_approval_level: 0
      });

      // Create notification for first level approver
      const firstRule = matchingRules[0];
      if (firstRule && firstRule.approverId) {
        const notification = {
          expenseId: expense.id,
          expenseReference: expense.reference || `EXP-${expense.id.substring(0, 8)}`,
          entityType: 'EXPENSE',
          amount: expense.amount,
          currency: expense.currency,
          submittedBy: currentUser?.name || currentUser?.id || 'Unknown',
          submittedAt: new Date().toISOString(),
          message: `Expense approval required (Level 1): ${expense.description} - ${formatCurrency(expense.amount, expense.currency)}`,
          assignedToUserId: firstRule.approverId,
          assignedToRole: firstRule.role || 'Approver',
          workflowRuleId: firstRule.id
        };

        await notificationsAPI.create(notification);
      }

      await loadExpensesFromAPI();
      await loadNotificationsFromAPI();

      // Refresh selectedExpense so the UI updates immediately
      const refreshed = await expensesAPI.getById(expense.id);
      const refreshedData = refreshed.data?.expense || refreshed.data;
      setSelectedExpense(refreshedData);

      showNotification('📤 Dépense soumise pour approbation', 'success');
      
    } catch (error: any) {
      console.error('❌ Failed to submit expense for approval:', error);
      console.error('❌ Response data:', error?.response?.data);
      showNotification('Erreur lors de la soumission: ' + (error?.response?.data?.message || error.message), 'error');
    }
  };

  // Approve expense
  const handleApproveExpense = async () => {
    if (!selectedExpense || !currentUser) return;

    try {
      console.log('🔐 [EXPENSE APPROVAL] Calling backend API to approve expense:', selectedExpense.id);

      // Call backend approval API with userId
      const result = await workflowAPI.approveExpense(selectedExpense.id, currentUser.id);

      console.log('🔐 [EXPENSE APPROVAL] Backend approval result:', result);

      // Remove notification for this expense (if it still exists)
      const notification = approvalNotifications.find(
        n => n.expenseId === selectedExpense.id && n.assignedToUserId === currentUser.id
      );
      if (notification) {
        try {
          await notificationsAPI.delete(notification.id);
        } catch (notifError: any) {
          // Notification might already be deleted by backend (on final approval) - that's OK
          if (notifError?.response?.status !== 404) {
            console.warn('⚠️ Failed to delete notification:', notifError);
          }
        }
        // Remove from local state regardless
        setApprovalNotifications(approvalNotifications.filter(n => n.id !== notification.id));
      }

      // Reload expense data from backend
      const updatedExpenseData = await expensesAPI.getById(selectedExpense.id);
      const updatedExpense = updatedExpenseData?.data || updatedExpenseData;

      console.log('🔐 [EXPENSE APPROVAL] Updated expense status:', updatedExpense.status);

      // Update both list state and selected expense
      setExpenses(expenses.map(exp => exp.id === selectedExpense.id ? updatedExpense : exp));
      setSelectedExpense(updatedExpense);

      // Reload notifications
      await loadNotificationsFromAPI();

      // Load approval history
      await loadApprovalHistory(selectedExpense.id);

      // Show appropriate message based on final status
      if (updatedExpense.status === WorkflowStatus.VALIDATED) {
        console.log('✅ [EXPENSE APPROVAL] Expense is VALIDATED - All approvals completed');
        showNotification('✅ Dépense entièrement approuvée et validée !', 'success');
      } else {
        console.log('🔐 [EXPENSE APPROVAL] Expense still PENDING_APPROVAL - Waiting for next level');
        showNotification('✅ Niveau d\'approbation complété. En attente de l\'approbation suivante.', 'success');
      }

    } catch (error) {
      console.error('❌ Failed to approve expense:', error);
      showNotification('Erreur lors de l\'approbation de la dépense', 'error');
    }
  };

  // Reject expense
  const handleRejectExpense = async () => {
    if (!selectedExpense || !currentUser || !rejectionNote.trim()) {
      showNotification('Veuillez fournir un motif de rejet', 'error');
      return;
    }

    try {
      console.log('🔐 [EXPENSE REJECTION] Calling backend API to reject expense:', selectedExpense.id);

      // Call backend rejection API with userId
      const result = await workflowAPI.rejectExpense(selectedExpense.id, currentUser.id, rejectionNote);

      console.log('🔐 [EXPENSE REJECTION] Backend rejection result:', result);

      // Remove notification for this expense (if it still exists)
      const notification = approvalNotifications.find(
        n => n.expenseId === selectedExpense.id && n.assignedToUserId === currentUser.id
      );
      if (notification) {
        try {
          await notificationsAPI.delete(notification.id);
        } catch (notifError: any) {
          // Notification might already be deleted by backend - that's OK
          if (notifError?.response?.status !== 404) {
            console.warn('⚠️ Failed to delete notification:', notifError);
          }
        }
        // Remove from local state regardless
        setApprovalNotifications(approvalNotifications.filter(n => n.id !== notification.id));
      }

      // Reload expense data from backend
      const updatedExpenseData = await expensesAPI.getById(selectedExpense.id);
      const updatedExpense = updatedExpenseData?.data || updatedExpenseData;

      // Update both list state and selected expense
      setExpenses(expenses.map(exp => exp.id === selectedExpense.id ? updatedExpense : exp));
      setSelectedExpense(updatedExpense);

      setShowRejectionModal(false);
      setRejectionNote('');

      // Reload notifications
      await loadNotificationsFromAPI();

      // Load approval history
      await loadApprovalHistory(selectedExpense.id);

      showNotification('❌ Dépense rejetée', 'info');

    } catch (error) {
      console.error('❌ Failed to reject expense:', error);
      showNotification('Erreur lors du rejet de la dépense', 'error');
    }
  };

  // Load approval history for an expense
  const loadApprovalHistory = async (expenseId: string) => {
    try {
      setIsLoadingHistory(true);
      const history = await workflowAPI.getApprovalHistory('expense', expenseId);
      setApprovalHistory(Array.isArray(history) ? history : []);
    } catch (error) {
      console.error('Failed to load approval history:', error);
      setApprovalHistory([]);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // View expense detail
  const handleViewDetail = async (expense: Expense) => {
    setSelectedExpense(expense);
    setView('DETAIL');
    await loadApprovalHistory(expense.id);
  };

  const handleCreate = () => {
    setFormData({ ...emptyExpense, id: Math.random().toString(36).substr(2, 9) });
    setIsEditing(false);
    setView('FORM');
  };

  const handleEdit = (expense: Expense) => {
    setFormData(expense);
    setIsEditing(true);
    setView('FORM');
  };

  const handleDelete = (expense: Expense) => {
    setExpenseToDelete(expense);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!expenseToDelete) return;
    
    try {
      await expensesAPI.delete(expenseToDelete.id);
      // Reload expenses from API after deletion
      await loadExpensesFromAPI();
      console.log('✅ Expense deleted successfully');
      setShowDeleteModal(false);
      setExpenseToDelete(null);
    } catch (error) {
      console.error('❌ Failed to delete expense:', error);
      showNotification('Erreur lors de la suppression. Veuillez réessayer.', 'error');
    }
  };

  const cancelDelete = () => {
    setShowDeleteModal(false);
    setExpenseToDelete(null);
  };

  const handleSave = async () => {
    if (!formData.description || !formData.amount || !formData.category) {
      showNotification('Description, Montant et Catégorie sont requis', 'warning');
      return;
    }
    
    setIsSaving(true);
    try {
      // Transform data to snake_case for API
      const apiData = {
        date: formData.date,
        category: formData.category,
        description: formData.description,
        amount: formData.amount,
        currency: formData.currency,
        payment_method: formData.paymentMethod,
        supplier: formData.vendor, // vendor maps to supplier in API
        tenantId: activeTenantId
      };
      
      if (isEditing) {
        // Update existing expense via API
        console.log('🔄 Updating expense:', formData.id);
        await expensesAPI.update(formData.id, apiData);
        console.log('✅ Expense updated successfully');
      } else {
        // Create new expense via API
        console.log('🔄 Creating expense...');
        await expensesAPI.create(apiData);
        console.log('✅ Expense created successfully');
      }
      
      // Reload expenses from API after save
      await loadExpensesFromAPI();
      setView('LIST');
    } catch (error) {
      console.error('❌ Failed to save expense:', error);
      showNotification('Erreur lors de la sauvegarde. Veuillez réessayer.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const formatCurrency = (amount: number, currency: Currency) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
    }).format(amount);
  };

  // Apply search filter on tenant-filtered data
  const filteredExpenses = tenantExpenses.filter(e => {
    // Search filter
    if (searchTerm && !(
      (e.description && e.description.toLowerCase().includes(searchTerm.toLowerCase())) || 
      (e.category && e.category.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (e.vendor && e.vendor.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (e.reference && e.reference.toLowerCase().includes(searchTerm.toLowerCase()))
    )) return false;
    
    // Status filter
    if (statusFilter && e.status !== statusFilter) return false;
    
    // Date Range filter
    if (startDate && e.date < startDate) return false;
    if (endDate && e.date > endDate) return false;
    
    return true;
  });

  // Helper: group totals by currency for a given status
  const getTotalsByCurrency = (status: string) => {
    return filteredExpenses
      .filter(e => e.status === status)
      .reduce((acc, curr) => {
        const currency = curr.currency;
        if (!acc[currency]) acc[currency] = 0;
        acc[currency] += parseFloat(curr.amount as any) || 0;
        return acc;
      }, {} as Record<Currency, number>);
  };

  const approvedTotals = getTotalsByCurrency('VALIDATED');
  const pendingTotals = getTotalsByCurrency('PENDING_APPROVAL');
  const draftTotals = getTotalsByCurrency('DRAFT');
  const rejectedTotals = getTotalsByCurrency('REJECTED');

  // Count by status
  const statusCounts = {
    approved: filteredExpenses.filter(e => e.status === 'VALIDATED').length,
    pending: filteredExpenses.filter(e => e.status === 'PENDING_APPROVAL').length,
    draft: filteredExpenses.filter(e => e.status === 'DRAFT').length,
    rejected: filteredExpenses.filter(e => e.status === 'REJECTED').length,
  };

  // Render currency totals for a status card
  const renderCurrencyTotals = (totals: Record<Currency, number>, colorClass: string) => {
    const currencies = Object.keys(totals) as Currency[];
    if (currencies.length === 0) {
      return <h3 className={`text-2xl font-bold ${colorClass}`}>$0.00</h3>;
    }
    if (currencies.length === 1) {
      return <h3 className={`text-2xl font-bold ${colorClass}`}>{formatCurrency(totals[currencies[0]], currencies[0])}</h3>;
    }
    return (
      <div className="space-y-0.5">
        {currencies.map(c => (
          <h3 key={c} className={`text-lg font-bold ${colorClass}`}>{formatCurrency(totals[c], c)}</h3>
        ))}
      </div>
    );
  };

  const handleExport = () => {
    const rows = filteredExpenses.map(e => ({
      Date: e.date || '',
      Description: e.description || '',
      Category: e.category || '',
      Vendor: e.vendor || '',
      'Payment Method': e.paymentMethod || '',
      Currency: e.currency || 'USD',
      Amount: Number(e.amount || 0),
      Status: e.status || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Expenses');
    XLSX.writeFile(wb, `expenses_export_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (view === 'DETAIL' && selectedExpense) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between">
          <button 
            onClick={() => { setView('LIST'); setSelectedExpense(null); }} 
            className="flex items-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={18} className="mr-2" /> Retour aux dépenses
          </button>
        </div>

        {/* Expense Detail Card */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {selectedExpense.reference || 'Dépense'}
                </h2>
                <p className="text-sm text-gray-500 mt-1">{selectedExpense.description}</p>
              </div>
              <div className="flex items-center gap-3">
                {getStatusBadge(selectedExpense.status)}
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Montant</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white">{formatCurrency(selectedExpense.amount, selectedExpense.currency)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Catégorie</p>
                <p className="text-sm font-medium text-gray-900 dark:text-white">{selectedExpense.category}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Date</p>
                <p className="text-sm text-gray-900 dark:text-white">{selectedExpense.date}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Mode de paiement</p>
                <p className="text-sm text-gray-900 dark:text-white">{selectedExpense.paymentMethod?.replace('_', ' ') || '-'}</p>
              </div>
            </div>
            {selectedExpense.vendor && (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Fournisseur</p>
                <p className="text-sm text-gray-900 dark:text-white">{selectedExpense.vendor}</p>
              </div>
            )}
            {selectedExpense.currentApprovalLevel !== undefined && selectedExpense.currentApprovalLevel > 0 && (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Niveau d'approbation actuel</p>
                <p className="text-sm font-medium text-blue-600 dark:text-blue-400">Niveau {selectedExpense.currentApprovalLevel}</p>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
            <div className="flex flex-wrap gap-3">
              {/* Submit for approval (only DRAFT + owner or has create permission) */}
              {selectedExpense.status === 'DRAFT' && (
                <button
                  onClick={() => handleSubmitForApproval(selectedExpense)}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors shadow-sm"
                >
                  <Send size={16} />
                  Soumettre pour approbation
                </button>
              )}

              {/* Approve/Reject (only PENDING_APPROVAL + authorized user + has approve permission) */}
              {canApprove && selectedExpense.status === 'PENDING_APPROVAL' && canUserApproveExpense(selectedExpense) && (
                <>
                  <button
                    onClick={handleApproveExpense}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors shadow-sm"
                  >
                    <CheckCircle size={16} />
                    Approuver la dépense
                  </button>
                  <button
                    onClick={() => { setRejectionNote(''); setShowRejectionModal(true); }}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors shadow-sm"
                  >
                    <X size={16} />
                    Rejeter
                  </button>
                </>
              )}

              {/* Waiting message */}
              {selectedExpense.status === 'PENDING_APPROVAL' && (
                <div className="flex items-center gap-2 px-4 py-2 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 rounded-lg border border-yellow-200 dark:border-yellow-700">
                  <Clock size={16} />
                  <span className="text-sm">⏳ En attente d'approbation</span>
                </div>
              )}

              {/* Edit (only DRAFT or REJECTED + has edit permission or is owner) */}
              {(selectedExpense.status === 'DRAFT' || selectedExpense.status === 'REJECTED') && (canEdit || selectedExpense.createdBy === currentUser?.id) && (
                <button
                  onClick={() => handleEdit(selectedExpense)}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg font-medium transition-colors"
                >
                  <Edit2 size={16} />
                  Modifier
                </button>
              )}

              {/* Delete: visible if user has delete permission or is admin */}
              {canDelete && (
                <button
                  onClick={() => handleDelete(selectedExpense)}
                  className="flex items-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-lg font-medium transition-colors"
                >
                  <Trash2 size={16} />
                  Supprimer
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Approval History */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
            <h3 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <History size={18} /> Historique du Workflow
            </h3>
          </div>
          <div className="p-4">
            {isLoadingHistory ? (
              <p className="text-center text-gray-500 py-4">Chargement...</p>
            ) : approvalHistory.length > 0 ? (
              <div className="space-y-3">
                {approvalHistory.map((entry: any, index: number) => {
                  const isRejection = entry.isRejection || (entry.approvedBy && entry.approvedBy.startsWith('REJECTED:'));
                  const rejectedBy = isRejection ? entry.approvedBy?.match(/\(by (.+)\)$/)?.[1] || 'Unknown' : '';
                  const rejectionComment = entry.rejectionComment || (isRejection ? entry.approvedBy?.replace(/^REJECTED: /, '').replace(/ \(by .+\)$/, '') : '');

                  return (
                    <div
                      key={entry.id || index}
                      className={`flex items-start gap-3 p-3 rounded-lg border ${
                        isRejection 
                          ? 'bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-800' 
                          : 'bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-sm ${
                        isRejection 
                          ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' 
                          : 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                      }`}>
                        {entry.level}
                      </div>
                      <div className="flex-1">
                        {isRejection ? (
                          <>
                            <p className="text-sm font-medium text-red-800 dark:text-red-300">
                              Niveau {entry.level} — Rejeté par {rejectedBy}
                            </p>
                            <p className="text-sm text-red-600 dark:text-red-400 italic">"{rejectionComment}"</p>
                          </>
                        ) : (
                          <p className="text-sm font-medium text-green-800 dark:text-green-300">
                            Niveau {entry.level} — Approuvé par {entry.userName || entry.approvedBy}
                          </p>
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(entry.approvedAt).toLocaleString('fr-FR')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-center text-gray-400 py-6">Aucun historique d'approbation</p>
            )}
          </div>
        </div>

        {/* Rejection Modal */}
        {showRejectionModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-6 m-4 animate-in zoom-in duration-200">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-full">
                  <AlertTriangle className="text-red-600 dark:text-red-400" size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">Rejeter la dépense</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Cette action sera enregistrée dans l'audit trail</p>
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Motif du rejet <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={rejectionNote}
                  onChange={(e) => setRejectionNote(e.target.value)}
                  maxLength={500}
                  rows={4}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none resize-none"
                  placeholder="Expliquez la raison du rejet..."
                />
                <p className="text-xs text-gray-400 mt-1 text-right">{rejectionNote.length}/500</p>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => { setShowRejectionModal(false); setRejectionNote(''); }}
                  className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
                >
                  Annuler
                </button>
                <button
                  onClick={handleRejectExpense}
                  disabled={!rejectionNote.trim()}
                  className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <X size={18} />
                  Confirmer le rejet
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (view === 'FORM') {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between">
          <button 
            onClick={() => setView('LIST')} 
            className="flex items-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            <ArrowLeft size={18} className="mr-2" /> Back to Expenses
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {isEditing ? 'Edit Expense' : 'Record Expense'}
          </h1>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="p-8 space-y-6">
            
            {/* Amount and Currency Section */}
            <div className="bg-gray-50 dark:bg-gray-700/30 p-6 rounded-lg border border-gray-100 dark:border-gray-600">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Total Amount & Currency</label>
                <div className="flex gap-4">
                    <div className="flex-1 relative">
                        <DollarSign className="absolute left-3 top-3 text-gray-400" size={20}/>
                        <input 
                            type="number" 
                            value={formData.amount || ''}
                            onChange={(e) => setFormData({...formData, amount: parseFloat(e.target.value) || 0})}
                            className="w-full pl-10 pr-4 py-3 text-xl font-bold border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                            placeholder="0.00"
                        />
                    </div>
                    <div className="w-1/3">
                        <select 
                            value={formData.currency}
                            onChange={(e) => setFormData({...formData, currency: e.target.value as Currency})}
                            className="w-full h-full py-3 px-4 text-lg font-bold border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                        >
                            <option value="USD">USD ($)</option>
                            <option value="CDF">CDF (FC)</option>
                            <option value="EUR">EUR (€)</option>
                        </select>
                    </div>
                </div>
                <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                    <Wallet size={12}/> Ensure you select the currency in which the expense was paid.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Date</label>
                <input 
                  type="date" 
                  value={formData.date}
                  onChange={(e) => setFormData({...formData, date: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Category</label>
                <select 
                   value={formData.category}
                   onChange={(e) => setFormData({...formData, category: e.target.value})}
                   className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                >
                    <option value="">Select Category...</option>
                    <option value="Office Supplies">Office Supplies</option>
                    <option value="Travel">Travel</option>
                    <option value="Utilities">Utilities</option>
                    <option value="Rent">Rent</option>
                    <option value="Salaries">Salaries</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Software">Software & Subscriptions</option>
                    <option value="Other">Other</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
                <input 
                  type="text" 
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="e.g. Lunch with Client, Paper purchase..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Vendor / Payee (Optional)</label>
                <input 
                  type="text" 
                  value={formData.vendor || ''}
                  onChange={(e) => setFormData({...formData, vendor: e.target.value})}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="e.g. Amazon, City Water"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Payment Method</label>
                <select 
                   value={formData.paymentMethod}
                   onChange={(e) => setFormData({...formData, paymentMethod: e.target.value as any})}
                   className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                >
                    <option value="CASH">Cash</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="MOBILE_MONEY">Mobile Money</option>
                    <option value="CARD">Credit/Debit Card</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-700/30 p-6 flex justify-end gap-3 border-t border-gray-200 dark:border-gray-700">
             <button 
                onClick={() => setView('LIST')}
                className="px-6 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
                Cancel
            </button>
            <button 
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-lg font-medium shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
                <Save size={18} />
                {isSaving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{isAgent ? t('expenses.myTitle', 'Mes Dépenses') : t('expenses.title')}</h1>
          <p className="text-sm text-gray-500">{isAgent ? t('expenses.mySubtitle', 'Créez et suivez vos demandes de dépenses') : t('expenses.subtitle', 'Track company spending')}</p>
        </div>
        <div className="flex gap-2">
            <button 
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-4 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm font-medium"
              title="Actualiser les statuts"
            >
              <RefreshCw size={18} className={isRefreshing ? 'animate-spin' : ''} />
              Actualiser
            </button>
            {!isAgent && (
            <button 
              onClick={handleExport}
              className="flex items-center gap-2 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-600 px-4 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors shadow-sm font-medium"
            >
              <ExcelIcon size={18} />
              Export Excel
            </button>
            )}
            <button 
              onClick={handleCreate}
              className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm font-medium"
            >
              <Plus size={18} />
              {isAgent ? t('expenses.new') : t('expenses.record', 'Record Expense')}
            </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Approved Totals */}
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">Validées</p>
              {renderCurrencyTotals(approvedTotals, 'text-green-600 dark:text-green-400')}
              <p className="text-xs text-gray-400 mt-1">{statusCounts.approved} dépense{statusCounts.approved > 1 ? 's' : ''}</p>
            </div>
            <div className="p-3 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-lg">
              <CheckCircle size={24} />
            </div>
          </div>

          {/* Pending Totals */}
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">En attente</p>
              {renderCurrencyTotals(pendingTotals, 'text-yellow-600 dark:text-yellow-400')}
              <p className="text-xs text-gray-400 mt-1">{statusCounts.pending} dépense{statusCounts.pending > 1 ? 's' : ''}</p>
            </div>
            <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-400 rounded-lg">
              <Clock size={24} />
            </div>
          </div>

          {/* Draft Totals */}
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">Brouillons</p>
              {renderCurrencyTotals(draftTotals, 'text-gray-600 dark:text-gray-300')}
              <p className="text-xs text-gray-400 mt-1">{statusCounts.draft} dépense{statusCounts.draft > 1 ? 's' : ''}</p>
            </div>
            <div className="p-3 bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded-lg">
              <Edit2 size={24} />
            </div>
          </div>

          {/* Rejected Totals */}
          <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">Rejetées</p>
              {renderCurrencyTotals(rejectedTotals, 'text-red-600 dark:text-red-400')}
              <p className="text-xs text-gray-400 mt-1">{statusCounts.rejected} dépense{statusCounts.rejected > 1 ? 's' : ''}</p>
            </div>
            <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg">
              <X size={24} />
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
               placeholder="Search description, category..." 
               className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
             />
             <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
           </div>
           
           <div className="flex gap-2 flex-wrap">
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

             <select
               value={statusFilter}
               onChange={(e) => setStatusFilter(e.target.value)}
               className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 dark:text-white text-sm"
             >
               <option value="">Tous les statuts</option>
               <option value="DRAFT">Brouillon</option>
               <option value="PENDING_APPROVAL">En attente</option>
               <option value="VALIDATED">Validée</option>
               <option value="REJECTED">Rejetée</option>
             </select>
           </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-xs uppercase font-semibold tracking-wider border-b border-gray-100 dark:border-gray-700">
                <th className="px-6 py-4">Réf.</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Description</th>
                <th className="px-6 py-4">Catégorie</th>
                <th className="px-6 py-4">Fournisseur</th>
                <th className="px-6 py-4">Méthode</th>
                <th className="px-6 py-4 text-right">Montant</th>
                <th className="px-6 py-4 text-center">Statut</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredExpenses.length > 0 ? (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <td className="px-6 py-4 text-xs text-gray-500 dark:text-gray-400 font-mono">
                        {exp.reference || '-'}
                    </td>
                    <td className="px-6 py-4 text-gray-500 dark:text-gray-400 text-sm">
                        <div className="flex items-center gap-2">
                            <Calendar size={14} /> {exp.date}
                        </div>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{exp.description}</td>
                    <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300">
                           <Tag size={12} /> {exp.category}
                        </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600 dark:text-gray-300 text-sm">{exp.vendor || '-'}</td>
                    <td className="px-6 py-4 text-xs text-gray-500 dark:text-gray-400 font-mono">
                        {exp.paymentMethod ? exp.paymentMethod.replace('_', ' ') : '-'}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-gray-900 dark:text-white">
                        {formatCurrency(exp.amount, exp.currency)}
                    </td>
                    <td className="px-6 py-4 text-center">
                        {getStatusBadge(exp.status)}
                    </td>
                    <td className="px-6 py-4 text-center">
                       <div className="flex justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button 
                                onClick={() => handleViewDetail(exp)}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                                title="Voir détails"
                            >
                                <Eye size={16} />
                            </button>
                            {(!exp.status || exp.status === 'DRAFT' || exp.status === 'REJECTED') && (canEdit || exp.createdBy === currentUser?.id) && (
                                <button 
                                    onClick={() => handleEdit(exp)}
                                    className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded transition-colors"
                                    title="Modifier"
                                >
                                    <Edit2 size={16} />
                                </button>
                            )}
                            {canDelete && (
                                <button 
                                    onClick={() => handleDelete(exp)}
                                    className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                                    title="Supprimer"
                                >
                                    <Trash2 size={16} />
                                </button>
                            )}
                       </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                        Aucune dépense trouvée.
                    </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && expenseToDelete && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-6 m-4 animate-in zoom-in duration-200">
            {/* Header */}
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-full">
                <Trash2 className="text-red-600 dark:text-red-400" size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">Delete Expense</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">This action cannot be undone</p>
              </div>
            </div>

            {/* Warning */}
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-4">
              <p className="text-sm text-red-800 dark:text-red-200">
                ⚠️ You are about to permanently delete this expense record.
              </p>
            </div>

            {/* Expense Details */}
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4 mb-6 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600 dark:text-gray-400">Date:</span>
                <span className="text-sm font-medium text-gray-900 dark:text-white">{expenseToDelete.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600 dark:text-gray-400">Description:</span>
                <span className="text-sm font-medium text-gray-900 dark:text-white">{expenseToDelete.description}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600 dark:text-gray-400">Category:</span>
                <span className="text-sm font-medium text-gray-900 dark:text-white">{expenseToDelete.category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600 dark:text-gray-400">Amount:</span>
                <span className="text-sm font-bold text-red-600 dark:text-red-400">
                  {formatCurrency(expenseToDelete.amount, expenseToDelete.currency)}
                </span>
              </div>
              {expenseToDelete.vendor && (
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600 dark:text-gray-400">Vendor:</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{expenseToDelete.vendor}</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={cancelDelete}
                className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors font-medium flex items-center justify-center gap-2"
              >
                <Trash2 size={18} />
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {showToast && (
        <div className={`fixed bottom-6 right-6 z-50 px-6 py-3 rounded-lg shadow-lg text-white font-medium transition-all duration-300 ${
          showToast.type === 'success' ? 'bg-green-600' :
          showToast.type === 'error' ? 'bg-red-600' :
          showToast.type === 'warning' ? 'bg-yellow-600' :
          'bg-blue-600'
        }`}>
          {showToast.message}
        </div>
      )}
    </div>
  );
};
