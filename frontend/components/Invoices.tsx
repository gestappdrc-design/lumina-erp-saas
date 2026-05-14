
import React, { useState, useMemo, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Invoice, InvoiceItem, InvoiceHistoryEntry, WorkflowStatus, PartnerType, Currency, ApprovalNotification, Payment, DeliveryNote, NormalizedInvoiceData } from '../types';
import { useData } from '../DataContext';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { useLanguage } from '../i18n/LanguageContext';
import { invoicesAPI, paymentsAPI, workflowAPI, inventoryMovementsAPI, dgiAPI, apiCredentialsAPI } from '../services/api';
import { notificationsAPI } from '../api/notifications';
import { 
  Plus, Download, Printer, Save, Trash2, Filter, ArrowLeft, 
  FileText, ShoppingCart, TrendingUp, TrendingDown, Eye, PenTool,
  CheckCircle, XCircle, AlertCircle, Check, Edit, X, Building, Search, User,
  Clock, History, UserCheck, Upload, FileDown,
  Hash, Calendar, CreditCard, StickyNote, Percent, Package, Users, Receipt, Sparkles, ChevronRight
} from 'lucide-react';
import { generateInvoicePDF } from './PdfGenerator';
import { ExcelIcon } from './icons/ExcelIcon';
import { numberToWords } from '../utils/numberToWords';
// xlsx is lazy-loaded on demand inside import/export handlers to keep
// it out of the initial bundle.
const loadXLSX = () => import('xlsx');

// Declare html2pdf for TypeScript
declare var html2pdf: any;

// Common units available for invoice line items
const INVOICE_UNITS = [
  'pcs', 'unité', 'service', 'kg', 'g', 't',
  'L', 'ml', 'm', 'cm', 'm²', 'm³',
  'hr', 'jour', 'mois', 'an',
  'boîte', 'carton', 'pack', 'lot', 'paire',
  'sac', 'bidon', 'rouleau', 'feuille'
];

const StatusBadge = ({ status }: { status: WorkflowStatus }) => {
  const colors = {
    [WorkflowStatus.DRAFT]: 'bg-gray-100 text-gray-700 border-gray-200',
    [WorkflowStatus.PENDING_APPROVAL]: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    [WorkflowStatus.VALIDATED]: 'bg-blue-50 text-blue-700 border-blue-200',
    [WorkflowStatus.PAID]: 'bg-green-50 text-green-700 border-green-200',
    [WorkflowStatus.CANCELLED]: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${colors[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
};

// 📋 Document type badge (Facture / Note de crédit / Note de débit / Devis / Proforma / Commande)
const TypeBadge = ({ type }: { type: Invoice['type'] }) => {
  const map: Record<string, { label: string; classes: string; icon: string }> = {
    INVOICE:     { label: 'Facture',         icon: '📋', classes: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800' },
    CREDIT_NOTE: { label: 'Note de crédit',  icon: '🧾', classes: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800' },
    DEBIT_NOTE:  { label: 'Note de débit',   icon: '🟢', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800' },
    QUOTE:       { label: 'Devis',           icon: '💬', classes: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700' },
    PROFORMA:    { label: 'Proforma',        icon: '📝', classes: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-300 dark:border-yellow-800' },
    ORDER:       { label: 'Commande',        icon: '🛒', classes: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/20 dark:text-indigo-300 dark:border-indigo-800' },
  };
  const cfg = map[type] || map.INVOICE;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cfg.classes}`}>
      <span>{cfg.icon}</span>
      <span>{cfg.label}</span>
    </span>
  );
};

export const InvoicesModule: React.FC = () => {
  const { t } = useLanguage();
  const location = useLocation();
  const { currentUser } = useTenantAuth(); // 🔒 Get real current user from auth context
  const { 
    invoices, setInvoices, 
    partners, setPartners, 
    products, setProducts, 
    companySettings, 
    docSettings, 
    approvalNotifications, setApprovalNotifications, 
    payments, setPayments, 
    deliveryNotes, setDeliveryNotes, 
    getFilteredWorkflowSettings, 
    getFilteredInvoices, 
    getFilteredPartners, 
    getFilteredProducts, 
    generateDocumentNumber,
    // DGI Normalized Invoices
    normalizedInvoices, setNormalizedInvoices,
    getFilteredNormalizedInvoices,
    activeTenantId,
    loadInvoicesFromAPI,
    loadProductsFromAPI
  } = useData();
  
  // 🔒 Get tenant-filtered data
  const tenantInvoices = getFilteredInvoices();
  const tenantPartners = getFilteredPartners();
  const tenantProducts = getFilteredProducts();
  const tenantNormalizedInvoices = getFilteredNormalizedInvoices();
  
  // DGI Config state - loaded from API credentials
  const [tenantDgiConfig, setTenantDgiConfig] = useState<any>(null);
  
  // Load DGI config from API credentials
  useEffect(() => {
    const loadDgiConfig = async () => {
      if (!activeTenantId) return;
      try {
        const credentials = await apiCredentialsAPI.list();
        console.log('[DGI Config] Raw credentials:', JSON.stringify(credentials, null, 2));
        
        if (Array.isArray(credentials)) {
          // Log each credential's properties
          credentials.forEach((cred: any, idx: number) => {
            console.log(`[DGI Config] Credential ${idx}:`, {
              service_id: cred.service_id,
              status: cred.status,
              name: cred.name
            });
          });
          
          // Find DGI credential for current tenant
          const dgiCredential = credentials.find(
            (cred: any) => cred.service_id === 'dgi_rdc' &&
              (cred.status === 'ACTIVE' || cred.status === 'active' || cred.status === 'CONNECTED')
          );
          console.log('[DGI Config] Found DGI credential:', dgiCredential);
          
          if (dgiCredential) {
            setTenantDgiConfig(dgiCredential);
          }
        }
      } catch (error) {
        console.error('[DGI Config] Failed to load:', error);
      }
    };
    loadDgiConfig();
  }, [activeTenantId]);
  
  // Get tenant-filtered workflow settings
  const workflowSettings = getFilteredWorkflowSettings() || { 
    tenantId: '', 
    autoApproveLimit: 0, 
    rules: [],
    purchaseAutoApproveLimit: 0,
    purchaseRules: []
  };
  
  console.log('[Invoices] Workflow Settings:', {
    salesInvoice: {
      autoApproveLimit: workflowSettings.autoApproveLimit,
      rulesCount: workflowSettings.rules.length
    },
    purchaseOrder: {
      autoApproveLimit: workflowSettings.purchaseAutoApproveLimit,
      rulesCount: workflowSettings.purchaseRules.length
    },
    salesRules: workflowSettings.rules.map(r => ({
      level: r.level,
      threshold: r.threshold,
      role: r.role,
      approverId: r.approverId,
      approverName: r.approverName
    })),
    purchaseRules: workflowSettings.purchaseRules.map(r => ({
      level: r.level,
      threshold: r.threshold,
      role: r.role,
      approverId: r.approverId,
      approverName: r.approverName
    }))
  });
  
  // 🔄 Load data from API on mount
  useEffect(() => {
    loadInvoicesFromAPI();
    loadProductsFromAPI();
  }, []);
  
  // Navigation State
  const [activeTab, setActiveTab] = useState<'SALES' | 'PURCHASES' | 'NORMALIZED'>('SALES');
  const [view, setView] = useState<'LIST' | 'CREATE' | 'VIEW'>('LIST');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  // Toggle between "ORIGINAL" and "DUPLICATA" stamp on the printed/PDF invoice.
  const [previewCopyLabel, setPreviewCopyLabel] = useState<'ORIGINAL' | 'DUPLICATA'>('ORIGINAL');

  // 🧾 Cancellation dialog state (delete / void / credit note)
  type CancelMode = 'delete' | 'void' | 'creditNote';
  const [cancelDialog, setCancelDialog] = useState<{
    invoice: Invoice;
    mode: CancelMode;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // 🧾 Debit note (note de débit) dialog state
  const [debitNoteDialog, setDebitNoteDialog] = useState<{ invoice: Invoice } | null>(null);
  const [debitNoteReason, setDebitNoteReason] = useState('');
  const [debitNoteItems, setDebitNoteItems] = useState<Array<{
    productId?: string | null;
    description: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
    taxRate: number;
  }>>([]);
  const [debitNoteSubmitting, setDebitNoteSubmitting] = useState(false);
  
  // 🐛 Debug: Log validated invoices for normalization tab
  useEffect(() => {
    if (activeTab === 'NORMALIZED') {
      const validatedForNormalization = tenantInvoices.filter(inv => {
        const isValidated = inv.status === WorkflowStatus.VALIDATED;
        const isNotOrder = inv.type !== 'ORDER';
        return isValidated && isNotOrder;
      });
      
      console.log(`📊 Normalized Invoices - Debug:`);
      console.log(`  Total tenant invoices: ${tenantInvoices.length}`);
      console.log(`  Filtered for normalization: ${validatedForNormalization.length}`);
      console.log(`  Active tenant ID: ${activeTenantId}`);
      
      if (validatedForNormalization.length > 0) {
        console.table(validatedForNormalization.map(inv => ({
          reference: inv.reference,
          partnerName: inv.partnerName,
          type: inv.type,
          status: inv.status,
          total: inv.total,
          tenantId: inv.tenantId,
          tenantMatch: inv.tenantId === activeTenantId
        })));
      } else {
        console.warn(`⚠️ No VALIDATED invoice found for normalization`);
        
        // Log all invoices to help debug
        const allStatuses = tenantInvoices.reduce((acc, inv) => {
          acc[inv.status] = (acc[inv.status] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
        
        console.log(`  Répartition des statuts:`, allStatuses);
        
        const validatedInvoices = tenantInvoices.filter(inv => inv.status === WorkflowStatus.VALIDATED);
        if (validatedInvoices.length > 0) {
          console.log(`  ⚠️ Il y a ${validatedInvoices.length} facture(s) VALIDATED, mais certaines sont peut-être des ORDERS:`);
          console.table(validatedInvoices.map(inv => ({
            reference: inv.reference,
            type: inv.type,
            status: inv.status,
            excluded: inv.type === 'ORDER' ? 'OUI (ORDER)' : 'NON'
          })));
        }
      }
    }
  }, [activeTab, tenantInvoices, activeTenantId]);
  
  // � Note: DGI normalization now uses real backend API (dgiAPI) - no more mock needed
  
  // Filter States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [partnerSearch, setPartnerSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [normalizationFilter, setNormalizationFilter] = useState<string>('ALL'); // ALL, PENDING, NORMALIZED
  
  // Approval Modal State
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [proformaInput, setProformaInput] = useState('');

  // History Panel State
  const [showHistory, setShowHistory] = useState(false);
  const [showRejectionModal, setShowRejectionModal] = useState(false);
  const [rejectionNote, setRejectionNote] = useState('');

  // Toast State
  const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error' | 'warning'} | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<Invoice>>({
    items: [],
    date: new Date().toISOString().split('T')[0],
    dueDate: new Date().toISOString().split('T')[0],
    status: WorkflowStatus.DRAFT,
    type: 'INVOICE',
    currency: 'USD',
    taxRate: 16 // Default 16% tax rate
  });

  // Handle navigation from Dashboard (opening specific invoice)
  useEffect(() => {
    console.log('[Invoices] 📍 Location state changed:', {
      hasState: !!location.state,
      state: location.state,
      openInvoiceId: location.state ? (location.state as any).openInvoiceId : null
    });
    
    if (location.state && (location.state as any).openInvoiceId) {
      const invoiceId = (location.state as any).openInvoiceId;
      const invoice = tenantInvoices.find(inv => inv.id === invoiceId);
      
      console.log('[Invoices] 🔍 Searching for invoice:', {
        invoiceId,
        invoiceFound: !!invoice,
        totalInvoices: tenantInvoices.length,
        invoiceType: invoice?.type
      });
      
      if (invoice) {
        // Set the correct tab based on invoice type
        if (invoice.type === 'ORDER') {
          setActiveTab('PURCHASES');
          console.log('[Invoices] ✅ Switched to PURCHASES tab');
        } else {
          setActiveTab('SALES');
          console.log('[Invoices] ✅ Switched to SALES tab');
        }
        
        // Open the invoice in VIEW mode
        setSelectedInvoice(invoice);
        setView('VIEW');
        console.log('[Invoices] ✅ Opened invoice in VIEW mode:', invoice.reference);
        
        // Clear the location state to prevent re-opening on refresh
        window.history.replaceState({}, document.title);
        console.log('[Invoices] 🧹 Cleared location state');
      } else {
        console.warn('[Invoices] ⚠️ Invoice not found with ID:', invoiceId);
      }
    }
  }, [location.state]);

  // --- DERIVED DATA ---
  
  const filteredList = useMemo(() => {
    return tenantInvoices.filter(inv => {
        // Filter by tab (SALES vs PURCHASE)
        if (activeTab === 'SALES') {
            if (!['INVOICE', 'QUOTE', 'PROFORMA', 'CREDIT_NOTE', 'DEBIT_NOTE'].includes(inv.type)) return false;
        } else {
            if (inv.type !== 'ORDER') return false;
        }
        
        // Filter by Search Query (reference or partner name)
        if (searchQuery.trim() !== '') {
            const query = searchQuery.toLowerCase();
            const matchReference = inv.reference.toLowerCase().includes(query);
            const matchPartner = inv.partnerName.toLowerCase().includes(query);
            if (!matchReference && !matchPartner) return false;
        }
        
        // Filter by Type
        if (typeFilter !== 'ALL' && inv.type !== typeFilter) return false;
        
        // Filter by Status
        if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
        
        // Filter by Partner (text search)
        if (partnerSearch.trim() !== '') {
            const searchLower = partnerSearch.toLowerCase();
            if (!inv.partnerName.toLowerCase().includes(searchLower)) return false;
        }
        
        // Filter by Date Range
        if (startDate) {
            if (inv.date < startDate) return false;
        }
        if (endDate) {
            if (inv.date > endDate) return false;
        }
        
        return true;
    });
  }, [tenantInvoices, activeTab, searchQuery, typeFilter, statusFilter, partnerSearch, startDate, endDate]);

  const stats = useMemo(() => {
     // Group totals by currency
     const totalByCurrency: Record<Currency, number> = {
       USD: 0,
       EUR: 0,
       CDF: 0
     };
     
     if (activeTab === 'NORMALIZED') {
       // For NORMALIZED tab, calculate from normalized invoices
       tenantNormalizedInvoices.forEach(normalized => {
         const invoice = tenantInvoices.find(inv => inv.id === normalized.invoiceId);
         if (invoice) {
           totalByCurrency[invoice.currency] += invoice.total;
         }
       });
     } else {
       // For SALES and PURCHASES tabs, use filtered list
       filteredList.forEach(inv => {
         totalByCurrency[inv.currency] += inv.total;
       });
     }
     
     // Filter out currencies with zero amount
     const currencyTotals = Object.entries(totalByCurrency)
       .filter(([_, amount]) => amount > 0)
       .map(([currency, amount]) => ({ currency: currency as Currency, amount }));
     
     const count = activeTab === 'NORMALIZED' ? tenantNormalizedInvoices.length : filteredList.length;
     const pending = activeTab === 'NORMALIZED' 
       ? tenantNormalizedInvoices.filter(n => n.status === 'NORMALIZING').length
       : filteredList.filter(i => i.status === WorkflowStatus.PENDING_APPROVAL).length;
     
     return { currencyTotals, count, pending };
  }, [filteredList, activeTab, tenantNormalizedInvoices, tenantInvoices]);

  // Get unique partners for current tab (clients for SALES, suppliers for PURCHASE) - tenant filtered
  const availablePartners = useMemo(() => {
    const relevantInvoices = tenantInvoices.filter(inv => {
      if (activeTab === 'SALES') {
        return ['INVOICE', 'QUOTE', 'PROFORMA', 'CREDIT_NOTE', 'DEBIT_NOTE'].includes(inv.type);
      } else {
        return inv.type === 'ORDER';
      }
    });
    
    const uniquePartners = new Map<string, string>();
    relevantInvoices.forEach(inv => {
      uniquePartners.set(inv.partnerId, inv.partnerName);
    });
    
    return Array.from(uniquePartners.entries()).map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tenantInvoices, activeTab]);

  // --- EFFECTS ---
  
  // Reset filters when switching tabs
  React.useEffect(() => {
    setSearchQuery('');
    setPartnerSearch('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setStartDate('');
    setEndDate('');
    setNormalizationFilter('ALL');
  }, [activeTab]);

  // --- HELPERS ---

  // Note: currentUser comes from TenantAuthContext (real authenticated user)

  // 🔐 Check if current user can approve/reject the invoice
  const canUserApproveInvoice = (invoice: Invoice): boolean => {
    if (!currentUser) return false;
    
    // Find the notification for this invoice assigned to current user
    const notification = approvalNotifications.find(
      n => n.invoiceId === invoice.id && n.assignedToUserId === currentUser.id
    );
    
    return !!notification; // User can approve only if they have a notification assigned to them
  };

  // 🔐 Handle invoice approval via backend API
  const handleApproveInvoice = async () => {
    if (!selectedInvoice || !currentUser) return;
    
    try {
      console.log('🔐 [APPROVAL] Calling backend API to approve invoice:', selectedInvoice.id);
      
      // Call backend approval API with userId
      const result = await workflowAPI.approveInvoice(selectedInvoice.id, currentUser.id, '');
      
      console.log('🔐 [APPROVAL] Backend approval result:', result);
      
      // Remove notification for this invoice (if it still exists)
      const notification = approvalNotifications.find(n => n.invoiceId === selectedInvoice.id);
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
      
      // Reload invoice data from backend
      const updatedInvoiceData = await invoicesAPI.getById(selectedInvoice.id);
      const updatedInvoice = updatedInvoiceData.data || updatedInvoiceData;
      
      // Update state
      setInvoices(invoices.map(inv => inv.id === selectedInvoice.id ? updatedInvoice : inv));
      setSelectedInvoice(updatedInvoice);
      
      // If invoice is now VALIDATED, handle stock and payment creation
      if (updatedInvoice.status === WorkflowStatus.VALIDATED) {
        console.log('🔐 [handleApproveInvoice] Invoice is VALIDATED - Creating payment, delivery note, and inventory movements');
        console.log('📦 Invoice items:', updatedInvoice.items);
        
        // Create inventory movements for each item
        try {
          const movementType = updatedInvoice.type === 'ORDER' ? 'IN' : 'OUT';
          const referenceType = updatedInvoice.type === 'ORDER' ? 'ORDER' : 'INVOICE';
          
          console.log(`📊 Creating ${movementType} movements for ${updatedInvoice.items.length} items`);
          
          for (const item of updatedInvoice.items) {
            if (item.productId) {
              console.log(`  - Product ${item.productName}: ${movementType} ${item.quantity} units`);
              
              const movementData = {
                productId: item.productId,
                type: movementType,
                quantity: item.quantity,
                referenceType: referenceType,
                referenceId: updatedInvoice.id,
                reason: `${updatedInvoice.type === 'ORDER' ? 'Purchase Order' : 'Sales Invoice'} ${updatedInvoice.number}`,
                unitCost: item.unitPrice
              };
              
              console.log('  Movement data:', movementData);
              
              const result = await inventoryMovementsAPI.create(movementData);
              console.log('  ✅ Movement created:', result);
            }
          }
          
          console.log('✅ [handleApproveInvoice] All inventory movements created successfully');
          
          // Reload products to reflect new stock levels
          console.log('🔄 Reloading products from API...');
          await loadProductsFromAPI();
          console.log('✅ Products reloaded');
        } catch (inventoryError) {
          console.error('❌ [handleApproveInvoice] Error creating inventory movements:', inventoryError);
          console.error('Error details:', inventoryError.response?.data || inventoryError.message);
        }
        
        // ✅ Create payment when VALIDATED (last approval)
        try {
          await createPendingPayment(updatedInvoice);
          console.log('✅ [handleApproveInvoice] Payment created successfully');
        } catch (paymentError) {
          console.error('❌ [handleApproveInvoice] Error creating payment:', paymentError);
        }
        
        // Create delivery note
        try {
          createDeliveryNote(updatedInvoice);
          console.log('✅ [handleApproveInvoice] Delivery note created successfully');
        } catch (deliveryError) {
          console.error('❌ [handleApproveInvoice] Error creating delivery note:', deliveryError);
        }
        
        showNotification('✅ Invoice fully approved and validated!', 'success');
      } else {
        console.log('🔐 [handleApproveInvoice] Invoice still PENDING_APPROVAL - No payment creation yet');
        showNotification('✅ Approval level completed. Waiting for next approval.', 'success');
      }
      
    } catch (error) {
      console.error('❌ Failed to approve invoice:', error);
      showNotification('Erreur lors de l\'approbation de la facture', 'error');
    }
  };

  // 🔐 Handle invoice rejection via backend API
  const handleRejectInvoice = async () => {
    if (!selectedInvoice || !rejectionNote.trim() || !currentUser) {
      showNotification('Please provide a rejection reason', 'error');
      return;
    }
    
    try {
      console.log('🔐 [REJECTION] Calling backend API to reject invoice:', selectedInvoice.id);
      
      // Call backend rejection API with userId
      const result = await workflowAPI.rejectInvoice(selectedInvoice.id, currentUser.id, rejectionNote);
      
      console.log('🔐 [REJECTION] Backend rejection result:', result);
      
      // Remove notification for this invoice (if it still exists)
      const notification = approvalNotifications.find(n => n.invoiceId === selectedInvoice.id);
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
      
      // Reload invoice data from backend
      const updatedInvoiceData = await invoicesAPI.getById(selectedInvoice.id);
      const updatedInvoice = updatedInvoiceData.data || updatedInvoiceData;
      
      // Update state
      setInvoices(invoices.map(inv => inv.id === selectedInvoice.id ? updatedInvoice : inv));
      setSelectedInvoice(updatedInvoice);
      
      setShowRejectionModal(false);
      setRejectionNote('');
      
      showNotification('❌ Invoice rejected', 'info');
      
    } catch (error) {
      console.error('❌ Failed to reject invoice:', error);
      showNotification('Erreur lors du rejet de la facture', 'error');
    }
  };

  const addHistoryEntry = (
    invoice: Invoice, 
    action: InvoiceHistoryEntry['action'],
    details?: string,
    changes?: Record<string, { from: any; to: any }>
  ): Invoice => {
    const entry: InvoiceHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      action,
      userName: currentUser?.name || 'Unknown User',
      userRole: currentUser?.role || 'Unknown Role',
      details,
      changes
    };

    return {
      ...invoice,
      history: [...(invoice.history || []), entry],
      lastModifiedBy: currentUser?.name || 'Unknown User',
      lastModifiedAt: new Date().toISOString()
    };
  };

  const formatCurrency = (amount: number, currency: Currency = 'USD') => {
    const formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2
    });
    return formatter.format(amount);
  };

  const showNotification = (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
    setShowToast({ message, type });
    setTimeout(() => setShowToast(null), 4000);
  };

  // --- ACTIONS ---

  const handleCreateNew = async () => {
    const isSales = activeTab === 'SALES';
    
    // � Generate sequential DRAFT number (async - loads fresh data from API)
    const draftRef = await generateDocumentNumber('invoices', 'DRAFT');
    
    setFormData({
      reference: draftRef,
      type: isSales ? 'INVOICE' : 'ORDER',
      items: [],
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date().toISOString().split('T')[0],
      subtotal: 0,
      taxAmount: 0,
      total: 0,
      status: WorkflowStatus.DRAFT,
      currency: 'USD',
      paymentMethod: 'BANK_TRANSFER'
    });
    setView('CREATE');
  };

  const handleEditInvoice = (invoice: Invoice) => {
    // Format dates to YYYY-MM-DD for HTML date inputs (handles ISO datetime strings)
    const formatDate = (d: string | undefined) => 
      d ? String(d).split('T')[0] : new Date().toISOString().split('T')[0];
    
    // Compute taxRate from stored data if not present
    let taxRate = invoice.taxRate;
    if (taxRate === undefined || taxRate === null) {
      if (invoice.subtotal && invoice.subtotal > 0 && invoice.taxAmount) {
        taxRate = Math.round((invoice.taxAmount / invoice.subtotal) * 100 * 100) / 100;
      } else {
        taxRate = invoice.type === 'ORDER' ? 0 : 16;
      }
    }
    
    setFormData({ 
      ...invoice, 
      date: formatDate(invoice.date),
      dueDate: formatDate(invoice.dueDate),
      taxRate,
    });
    setView('CREATE');
  };

  const addItemFromStock = (productId: string) => {
    const product = tenantProducts.find(p => p.id === productId);
    if (!product) return;

    console.log('🔍 Adding product from stock:', {
      product: product,
      cost: product.priceDetails.cost,
      selling: product.priceDetails.selling,
      type: formData.type
    });

    const unitPrice = Number(formData.type === 'ORDER' ? product.priceDetails.cost : product.priceDetails.selling) || 0;
    
    console.log('🔍 Calculated unitPrice:', unitPrice, 'type:', typeof unitPrice);

    const newItem: InvoiceItem = {
      id: Math.random().toString(36).substr(2, 9),
      productId: product.id,
      productName: product.name,
      quantity: 1,
      unit: (product as any).unit || 'pcs',
      unitPrice: unitPrice,
      total: unitPrice
    };
    
    console.log('🔍 New item:', newItem);

    const newItems = [...(formData.items || []), newItem];
    recalculateTotals(newItems);
  };

  const addCustomItem = () => {
    const newItem: InvoiceItem = {
      id: Math.random().toString(36).substr(2, 9),
      productId: null,
      productName: '',
      quantity: 1,
      unit: 'pcs',
      unitPrice: 0,
      total: 0
    };

    const newItems = [...(formData.items || []), newItem];
    recalculateTotals(newItems);
  };

  const removeItem = (itemId: string) => {
    const newItems = (formData.items || []).filter(i => i.id !== itemId);
    recalculateTotals(newItems);
  };

  const updateItem = (itemId: string, field: keyof InvoiceItem, value: string | number) => {
    const newItems = (formData.items || []).map(item => {
      if (item.id === itemId) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
            const qty = Number(field === 'quantity' ? value : item.quantity) || 0;
            const price = Number(field === 'unitPrice' ? value : item.unitPrice) || 0;
            updatedItem.total = qty * price;
        }
        return updatedItem;
      }
      return item;
    });
    recalculateTotals(newItems);
  };

  const recalculateTotals = (
    items: InvoiceItem[],
    customTaxRate?: number,
    customDiscount?: { type: 'PERCENT' | 'AMOUNT' | undefined; value: number }
  ) => {
    const subtotal = items.reduce((acc, item) => acc + (Number(item.total) || 0), 0);

    // Apply discount on subtotal first
    const discountType = customDiscount?.type !== undefined ? customDiscount.type : formData.discountType;
    const discountValue = customDiscount?.value !== undefined ? customDiscount.value : (formData.discountValue || 0);
    let discountAmount = 0;
    if (discountType === 'PERCENT') {
      discountAmount = subtotal * (Math.max(0, Math.min(100, discountValue)) / 100);
    } else if (discountType === 'AMOUNT') {
      discountAmount = Math.max(0, Math.min(subtotal, discountValue));
    }
    const netSubtotal = Math.max(0, subtotal - discountAmount);

    // Tax is only applied to sales invoices, NOT to purchase orders
    const shouldApplyTax = formData.type !== 'ORDER';
    const currentTaxRate = customTaxRate !== undefined ? customTaxRate : (formData.taxRate || 16);
    const tax = shouldApplyTax ? netSubtotal * (currentTaxRate / 100) : 0;

    setFormData({
      ...formData,
      items,
      subtotal,
      discountType,
      discountValue,
      discountAmount,
      taxRate: currentTaxRate,
      taxAmount: tax,
      total: netSubtotal + tax
    });
  };

  const saveInvoice = async () => {
    if(!formData.partnerId) {
        showNotification("Please select a partner", "error");
        return;
    }

    if (!formData.id && !activeTenantId) {
        showNotification(
          "Impossible de créer une facture : aucun tenant actif. Déconnectez-vous et reconnectez-vous avec un compte associé à une entreprise (tenant).",
          "error"
        );
        console.error('❌ Cannot create invoice: activeTenantId is null. Current user:', currentUser?.email);
        return;
    }

    try {
      if (formData.id) {
          // Update existing invoice via API
          const updatedInvoice = { 
              ...formData,
              lastModifiedAt: new Date().toISOString(),
              lastModifiedBy: currentUser?.name || 'Unknown User',
          };
          await invoicesAPI.update(formData.id, updatedInvoice);
          console.log('✅ Invoice updated successfully');
          showNotification("Document updated successfully");
      } else {
          // Create new invoice via API
          const newInvoice = {
              ...formData,
              tenantId: activeTenantId, // 🔒 Assign tenant for isolation
              createdAt: new Date().toISOString(),
              createdBy: currentUser?.id, // Use user ID instead of name for foreign key
          };
          await invoicesAPI.create(newInvoice);
          console.log('✅ Invoice created successfully');
          showNotification("Document saved successfully");
      }
      
      // Reload invoices from API after save
      await loadInvoicesFromAPI();
      setView('LIST');
    } catch (error) {
      console.error('❌ Failed to save invoice:', error);
      showNotification("Failed to save document. Please try again.", "error");
    }
  };

  const viewInvoice = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setView('VIEW');
  };
  
  // ❌ Smart cancellation — routes to the right legal operation:
  //   DRAFT                             → physical DELETE
  //   VALIDATED (unpaid, non-DGI)       → VOID (marks CANCELLED)
  //   PAID, DGI-declared, or refused    → CREDIT NOTE (avoir)
  const handleDeleteInvoice = (id: string) => {
    const inv = tenantInvoices.find(i => i.id === id);
    if (!inv) return;

    if (inv.status === WorkflowStatus.CANCELLED) {
      showNotification('Cette facture est déjà annulée.', 'error');
      return;
    }

    let mode: CancelMode;
    if (inv.status === WorkflowStatus.DRAFT) {
      mode = 'delete';
    } else if (inv.status === WorkflowStatus.PAID || inv.dgiStatus === 'NORMALIZED' || !!inv.dgiReference) {
      mode = 'creditNote';
    } else {
      mode = 'void';
    }

    setCancelReason('');
    setCancelDialog({ invoice: inv, mode });
  };

  // Submit the cancellation dialog — calls the correct API for the chosen mode
  const submitCancelDialog = async () => {
    if (!cancelDialog) return;
    const { invoice: inv, mode } = cancelDialog;
    const reason = cancelReason.trim();

    // DRAFT → no reason required
    if (mode === 'delete') {
      setCancelSubmitting(true);
      try {
        await invoicesAPI.delete(inv.id);
        await loadInvoicesFromAPI();
        showNotification('Brouillon supprimé avec succès');
        setCancelDialog(null);
      } catch (error: any) {
        showNotification(error?.response?.data?.message || 'Échec de la suppression.', 'error');
      } finally {
        setCancelSubmitting(false);
      }
      return;
    }

    if (reason.length < 3) {
      showNotification('Motif requis (min. 3 caractères).', 'error');
      return;
    }

    setCancelSubmitting(true);
    try {
      if (mode === 'creditNote') {
        const res = await invoicesAPI.createCreditNote(inv.id, reason);
        await loadInvoicesFromAPI();
        showNotification(res?.message || 'Avoir émis avec succès.');
      } else {
        const res = await invoicesAPI.void(inv.id, reason);
        await loadInvoicesFromAPI();
        showNotification(res?.message || 'Facture annulée avec succès.');
      }
      setCancelDialog(null);
    } catch (error: any) {
      const data = error?.response?.data;
      // Backend may escalate VOID → CREDIT NOTE (e.g. invoice was paid meanwhile)
      if (mode === 'void' && (data?.code === 'PAID_REQUIRES_CREDIT_NOTE' || data?.code === 'DGI_REQUIRES_CREDIT_NOTE')) {
        showNotification(data.message || 'Émission d\'un avoir requise.', 'warning');
        setCancelDialog({ ...cancelDialog, mode: 'creditNote' });
      } else {
        showNotification(data?.message || 'Échec de l\'opération.', 'error');
      }
    } finally {
      setCancelSubmitting(false);
    }
  };

  // 🧾 Open the debit-note dialog with the original invoice items pre-filled
  const openDebitNoteDialog = (inv: Invoice) => {
    const prefill = (inv.items || []).map(it => ({
      productId: it.productId || null,
      description: it.description || '',
      quantity: Math.abs(Number(it.quantity) || 0),
      unit: it.unit || 'pcs',
      unitPrice: Math.abs(Number(it.unitPrice) || 0),
      taxRate: Number(it.taxRate) || 0,
    }));
    setDebitNoteItems(prefill.length > 0 ? prefill : [{
      description: '', quantity: 1, unit: 'pcs', unitPrice: 0, taxRate: 0
    }]);
    setDebitNoteReason('');
    setDebitNoteDialog({ invoice: inv });
  };

  const submitDebitNote = async () => {
    if (!debitNoteDialog) return;
    const { invoice: inv } = debitNoteDialog;
    const reason = (debitNoteReason || '').trim();
    if (reason.length < 3) {
      showNotification('Le motif doit contenir au moins 3 caractères.', 'warning');
      return;
    }
    const validItems = debitNoteItems.filter(it => (it.description || '').trim() !== '' && Number(it.quantity) > 0);
    if (validItems.length === 0) {
      showNotification('Ajoutez au moins un article avec une quantité.', 'warning');
      return;
    }
    setDebitNoteSubmitting(true);
    try {
      const res = await invoicesAPI.createDebitNote(inv.id, reason, validItems);
      await loadInvoicesFromAPI();
      showNotification(res?.message || 'Note de débit créée avec succès.');
      setDebitNoteDialog(null);
    } catch (error: any) {
      const data = error?.response?.data;
      showNotification(data?.message || 'Échec de la création de la note de débit.', 'error');
    } finally {
      setDebitNoteSubmitting(false);
    }
  };
  // Action: Download Invoice PDF
  const handleDownloadInvoice = async (invoice: Invoice) => {
      showNotification('Generating PDF...', 'success');

      try {
          const partner = tenantPartners.find(p => p.id === invoice.partnerId);
          generateInvoicePDF(invoice, partner, companySettings, docSettings, formatCurrency, undefined, previewCopyLabel);
          showNotification('PDF downloaded successfully!', 'success');
      } catch (err: any) {
          console.error('[PDF] Generation error:', err);
          showNotification('PDF generation failed. Please try again.', 'error');
      }
  };

  // Action: Normalize Invoice with DGI (via Backend API)
  const handleNormalizeInvoice = async (invoiceId: string) => {
    if (!activeTenantId) {
      showNotification('Erreur: Aucun tenant actif', 'error');
      return;
    }

    if (!tenantDgiConfig) {
      showNotification('Configuration DGI manquante. Veuillez configurer votre API DGI dans Paramètres > DGI.', 'error');
      return;
    }

    const invoice = tenantInvoices.find(inv => inv.id === invoiceId);
    if (!invoice) {
      showNotification('Facture introuvable', 'error');
      return;
    }

    // Check if already normalizing or normalized
    const existingNormalized = normalizedInvoices.find(n => n.invoiceId === invoiceId);
    if (existingNormalized?.status === 'NORMALIZED') {
      showNotification('Cette facture est déjà normalisée', 'warning');
      return;
    }
    if (existingNormalized?.status === 'NORMALIZING') {
      showNotification('Normalisation en cours...', 'warning');
      return;
    }

    // Create temporary normalizing status in UI (will be replaced by server response)
    const timestamp = new Date().toISOString();
    const tempNormalizingData: NormalizedInvoiceData = {
      id: `temp-${Date.now()}`,
      tenantId: activeTenantId,
      invoiceId: invoice.id,
      status: 'NORMALIZING' as any,
      normalizationAttempts: 1,
      lastAttemptAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp
    };

    // Show normalizing status in UI
    setNormalizedInvoices(prev => [...prev.filter(n => n.invoiceId !== invoiceId), tempNormalizingData]);
    showNotification('Normalisation en cours...', 'success');

    try {
      // 🚀 Call REAL Backend API instead of mock
      console.log('[DGI] Calling backend API to normalize invoice:', invoiceId);
      const result = await dgiAPI.normalizeInvoice(invoiceId);

      if (result.success && result.data) {
        console.log('[DGI] ✅ Invoice normalized successfully:', result.data);
        
        // Replace temp data with real data from server
        const normalizedData: NormalizedInvoiceData = {
          ...result.data,
          status: 'NORMALIZED' as any
        };
        
        // Update state with server data
        setNormalizedInvoices(prev => prev.map(n => 
          n.invoiceId === invoiceId ? normalizedData : n
        ));
        
        showNotification('✅ Facture normalisée avec succès!', 'success');
      } else {
        // Handle server error response
        console.error('[DGI] ❌ Server returned error:', result);
        
        const failedData: NormalizedInvoiceData = {
          ...tempNormalizingData,
          status: 'NORMALIZATION_FAILED' as any,
          errorMessage: result.message || 'Échec de la normalisation',
          errorCode: 'SERVER_ERROR',
          updatedAt: new Date().toISOString()
        };
        
        setNormalizedInvoices(prev => prev.map(n => 
          n.invoiceId === invoiceId ? failedData : n
        ));
        
        showNotification(result.message || 'Échec de la normalisation', 'error');
      }
    } catch (error: any) {
      console.error('[DGI] ❌ API Error:', error);
      
      const errorMessage = error?.response?.data?.message || error?.message || 'Erreur de connexion au serveur';
      
      const failedData: NormalizedInvoiceData = {
        ...tempNormalizingData,
        status: 'NORMALIZATION_FAILED' as any,
        errorMessage: errorMessage,
        errorCode: 'API_ERROR',
        updatedAt: new Date().toISOString()
      };
      
      setNormalizedInvoices(prev => prev.map(n => 
        n.invoiceId === invoiceId ? failedData : n
      ));
      
      showNotification(`❌ ${errorMessage}`, 'error');
    }
  };

  // Action: Download Normalized Invoice PDF (with DGI signature and QR code)
  const handleDownloadNormalizedInvoice = async (invoice: Invoice, normalizedData: any) => {
    showNotification('Génération du PDF avec signature DGI...', 'success');

    try {
      const partner = tenantPartners.find(p => p.id === invoice.partnerId);
      // ✅ Pass normalizedData to generateInvoicePDF to include DGI elements
      generateInvoicePDF(invoice, partner, companySettings, docSettings, formatCurrency, normalizedData, previewCopyLabel);
      showNotification('PDF téléchargé avec succès!', 'success');
    } catch (err: any) {
      console.error('[PDF] Generation error:', err);
      showNotification('Échec de la génération du PDF.', 'error');
    }
  };

  // --- AUTO-CREATE PENDING PAYMENT ---
  const createPendingPayment = async (invoice: Invoice) => {
    console.log('🔐 [createPendingPayment] CALLED with invoice:', invoice.reference);
    console.log('🔐 [createPendingPayment] Invoice ID:', invoice.id);
    console.log('🔐 [createPendingPayment] Invoice total:', invoice.total, invoice.currency);
    
    // Check if payment already exists for this invoice
    const existingPayment = payments.find(p => p.invoiceId === invoice.id);
    console.log('🔐 [createPendingPayment] Existing payment check:', existingPayment ? 'FOUND - Skipping' : 'NOT FOUND - Creating');
    
    if (existingPayment) {
      console.log('🔐 [createPendingPayment] Payment already exists for invoice:', invoice.reference);
      return;
    }

    console.log('🔐 [createPendingPayment] Generating payment object...');
    const paymentReference = await generateDocumentNumber('payments', 'PAY');
    console.log('🔐 [createPendingPayment] Generated reference:', paymentReference);
    
    const newPayment: Payment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      reference: paymentReference, // 🔢 Sequential numbering
      invoiceId: invoice.id,
      invoiceReference: invoice.reference,
      partnerName: invoice.partnerName,
      date: new Date().toISOString().split('T')[0],
      amount: 0, // Start with 0 to allow partial payments
      currency: invoice.currency,
      method: 'BANK_TRANSFER', // Default method, can be changed later
      type: invoice.type === 'ORDER' ? 'OUTGOING' : 'INCOMING',
      status: 'PENDING',
      note: `Auto-generated payment for ${invoice.reference}`,
      tenantId: activeTenantId, // 🔒 Assign tenant for isolation
      createdAt: new Date().toISOString(),
      paymentHistory: [] // Initialize empty history
    };
    
    console.log('🔐 [createPendingPayment] Payment object created:', {
      id: newPayment.id,
      reference: newPayment.reference,
      invoiceId: newPayment.invoiceId,
      amount: newPayment.amount,
      currency: newPayment.currency
    });

    try {
      console.log('🔐 [createPendingPayment] Calling paymentsAPI.create...');
      // Save to database
      await paymentsAPI.create(newPayment);
      console.log('✅ [createPendingPayment] Payment saved to database:', newPayment.reference);
      
      // Update local state
      setPayments([newPayment, ...payments]);
      console.log('✅ [createPendingPayment] Local state updated');
      
      showNotification(`Payment ${newPayment.reference} created and awaiting registration`, 'success');
    } catch (error) {
      console.error('❌ [createPendingPayment] Failed to create payment:', error);
      console.error('❌ [createPendingPayment] Error details:', {
        message: error?.message,
        response: error?.response?.data
      });
      showNotification('Erreur lors de la création du paiement', 'error');
      throw error; // Re-throw to be caught by caller
    }
  };

  // --- AUTO-CREATE DELIVERY NOTE ---
  const createDeliveryNote = async (invoice: Invoice) => {
    // Only create delivery note for Sales Invoices (not Purchase Orders)
    if (invoice.type === 'ORDER') {
      console.log('Skipping delivery note creation for Purchase Order:', invoice.reference);
      return;
    }

    // Check if delivery note already exists for this invoice
    const existingDeliveryNote = deliveryNotes.find(dn => dn.invoiceId === invoice.id);
    if (existingDeliveryNote) {
      console.log('Delivery note already exists for invoice:', invoice.reference);
      return;
    }

    // Get partner information for delivery address - tenant filtered
    const partner = tenantPartners.find(p => p.name === invoice.partnerName);
    const partnerAddress = partner?.address || 'Address to be completed';
    const deliveryAddress = typeof partnerAddress === 'string' 
      ? partnerAddress 
      : `${partnerAddress.street}, ${partnerAddress.city}, ${partnerAddress.country}`;

    // Generate reference first (async operation)
    const reference = await generateDocumentNumber('deliveryNotes'); // 🔢 Uses deliveryNotePrefix from settings

    const newDeliveryNote: DeliveryNote = {
      id: `dn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      reference,
      invoiceId: invoice.id,
      invoiceReference: invoice.reference,
      partnerName: invoice.partnerName,
      deliveryDate: new Date().toISOString().split('T')[0],
      deliveryAddress: deliveryAddress,
      items: invoice.items, // Copy all items from invoice
      notes: `Auto-generated delivery note for ${invoice.reference}`,
      tenantId: activeTenantId, // 🔒 Assign tenant for isolation
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    setDeliveryNotes([newDeliveryNote, ...deliveryNotes]);
    showNotification(`Delivery Note ${newDeliveryNote.reference} created automatically`, 'success');
  };

  // --- WORKFLOW ENGINE ---
  const handleStatusUpdate = async (newStatus: WorkflowStatus) => {
    if (!selectedInvoice) return;

    // NEW: Intercept Approval to ask for Proforma Ref
    if (newStatus === WorkflowStatus.PENDING_APPROVAL && selectedInvoice.status === WorkflowStatus.DRAFT) {
        setProformaInput(selectedInvoice.externalReference || '');
        setShowApprovalModal(true);
        return;
    }

    // Inventory Impact Logic: Only affect stock when moving TO Validated state FROM a non-Validated state
    if (newStatus === WorkflowStatus.VALIDATED && selectedInvoice.status !== WorkflowStatus.VALIDATED) {
         // If Purchase Order, we are receiving stock (+1)
         // If Sales Invoice, we are shipping stock (-1)
         const multiplier = selectedInvoice.type === 'ORDER' ? 1 : -1;
         
         const updatedProducts = tenantProducts.map(product => {
             const item = selectedInvoice.items.find(i => i.productId === product.id);
             if (item) {
                 return { 
                    ...product, 
                    stockLevel: product.stockLevel + (item.quantity * multiplier) 
                 };
             }
             return product;
         });
         setProducts(updatedProducts);
         showNotification(selectedInvoice.type === 'ORDER' ? "Stock levels increased" : "Stock deducted from inventory");
    }

    // Inventory Restoration Logic: Restore stock when cancelling a previously VALIDATED invoice
    if (newStatus === WorkflowStatus.CANCELLED && selectedInvoice.status === WorkflowStatus.VALIDATED) {
         // Reverse the stock movement:
         // If it was a Purchase Order, we remove the received stock (-1)
         // If it was a Sales Invoice, we restore the deducted stock (+1)
         const multiplier = selectedInvoice.type === 'ORDER' ? -1 : 1;
         
         const updatedProducts = tenantProducts.map(product => {
             const item = selectedInvoice.items.find(i => i.productId === product.id);
             if (item) {
                 return { 
                    ...product, 
                    stockLevel: product.stockLevel + (item.quantity * multiplier) 
                 };
             }
             return product;
         });
         setProducts(updatedProducts);
         showNotification(selectedInvoice.type === 'ORDER' ? "Stock levels adjusted (received stock removed)" : "Stock restored to inventory");
    }
    
    // Update Invoice State with history
    const actionMap: Record<WorkflowStatus, InvoiceHistoryEntry['action']> = {
      [WorkflowStatus.DRAFT]: 'EDITED',
      [WorkflowStatus.PENDING_APPROVAL]: 'SUBMITTED',
      [WorkflowStatus.VALIDATED]: 'VALIDATED',
      [WorkflowStatus.PAID]: 'PAID',
      [WorkflowStatus.CANCELLED]: 'CANCELLED'
    };

    const updatedInvoice = addHistoryEntry(
        { ...selectedInvoice, status: newStatus },
        actionMap[newStatus],
        `Status changed to ${newStatus.replace('_', ' ')}`,
        { status: { from: selectedInvoice.status, to: newStatus } }
    );
    
    // Remove notification if status changes from PENDING_APPROVAL
    if (selectedInvoice.status === WorkflowStatus.PENDING_APPROVAL && newStatus !== WorkflowStatus.PENDING_APPROVAL) {
      const notificationToRemove = approvalNotifications.find(n => n.invoiceId === selectedInvoice.id);
      if (notificationToRemove) {
        // Delete from DB
        notificationsAPI.delete(notificationToRemove.id).catch(err => 
          console.error('Failed to delete notification:', err)
        );
        // Remove from state
        setApprovalNotifications(approvalNotifications.filter(n => n.invoiceId !== selectedInvoice.id));
      }
    }
    
    // Note: Payment creation is handled by the approval workflow (confirmApproval)
    // AUTO-CREATE DELIVERY NOTE when invoice is VALIDATED
    if (newStatus === WorkflowStatus.VALIDATED && selectedInvoice.status !== WorkflowStatus.VALIDATED) {
      createDeliveryNote(updatedInvoice);
    }
    
    // Save to database
    try {
      await invoicesAPI.update(selectedInvoice.id, {
        status: updatedInvoice.status,
        history: updatedInvoice.history
      });
      
      setInvoices(invoices.map(inv => inv.id === selectedInvoice.id ? updatedInvoice : inv));
      setSelectedInvoice(updatedInvoice);
      showNotification(`Status updated to ${newStatus.replace('_', ' ')}`);
    } catch (error) {
      console.error('❌ Failed to update invoice status:', error);
      showNotification('Erreur lors de la mise à jour du statut', 'error');
    }
  };

  // ========================================
  // 🔐 NOUVELLE LOGIQUE D'APPROBATION MULTI-NIVEAUX
  // ========================================
  const confirmApproval = async () => {
    if (!selectedInvoice) return;
    
    // === VALIDATION 1: Reference obligatoire ===
    if (!proformaInput.trim()) {
        showNotification("Please enter the reference number.", "error");
        return;
    }

    // === VALIDATION 2: Vérifier que la grille d'approbation est configurée ===
    const isPurchaseOrder = selectedInvoice.type === 'ORDER';
    // Use different rules for Purchase Orders vs Sales Invoices
    const applicableRules = isPurchaseOrder ? workflowSettings.purchaseRules : workflowSettings.rules;
    const autoApproveLimit = isPurchaseOrder ? workflowSettings.purchaseAutoApproveLimit : workflowSettings.autoApproveLimit;

    console.log('🔐 [APPROVAL] Starting approval validation:', {
      documentType: isPurchaseOrder ? 'Purchase Order' : 'Sales Invoice',
      invoiceTotal: selectedInvoice.total,
      autoApproveLimit,
      rulesCount: applicableRules.length,
      currentApprovalLevel: selectedInvoice.currentApprovalLevel || 0
    });

    // Si le montant dépasse la limite auto-approve ET qu'il n'y a pas de règles configurées
    if (selectedInvoice.total > autoApproveLimit && applicableRules.length === 0) {
      showNotification(
        "❌ Configuration requise: La grille d'approbation n'est pas configurée. Veuillez configurer les règles d'approbation dans les paramètres avant de soumettre ce document.",
        "error"
      );
      console.error('🔐 [APPROVAL] BLOCKED: No workflow rules configured for amounts above auto-approve limit');
      return;
    }

    // LOGIC TRANSFORMATION: Draft -> Invoice
    let newReference = selectedInvoice.reference;
    let newType = selectedInvoice.type;
    let proformaRef = selectedInvoice.proformaReference;
    let draftReference = selectedInvoice.draftReference; // Preserve existing draft reference

    // 1. Generate permanent Reference if it's currently a Draft
    if (newReference.startsWith('DRAFT') || newReference.startsWith('QUO') || newReference.startsWith('PRF')) {
         proformaRef = selectedInvoice.reference;
         // Store original DRAFT reference for traceability
         if (!draftReference) {
           draftReference = selectedInvoice.reference;
         }
         
         // Determine the correct prefix based on document type
         let prefix: string;
         if (selectedInvoice.type === 'ORDER') {
           prefix = docSettings.orderPrefix?.replace(/-$/, '') || 'PO';
         } else if (selectedInvoice.type === 'QUOTE') {
           // Quote will be converted to Invoice, use invoice prefix
           prefix = docSettings.invoicePrefix?.replace(/-$/, '') || 'INV';
         } else {
           // INVOICE or PROFORMA
           prefix = docSettings.invoicePrefix?.replace(/-$/, '') || 'INV';
         }
         
         newReference = await generateDocumentNumber('invoices', prefix);
         console.log(`🔍 Traceability: DRAFT "${draftReference}" → Final "${newReference}" (type: ${selectedInvoice.type})`);
    }

    // 2. Transform Type to INVOICE (if it was Quote/Proforma)
    if (['QUOTE', 'PROFORMA'].includes(selectedInvoice.type)) {
        newType = 'INVOICE';
    }

    // === WORKFLOW LOGIC ===
    let finalStatus = WorkflowStatus.PENDING_APPROVAL;
    let notificationNeeded = true;
    let updatedInvoice: Invoice;

    // === CAS 1: Auto-approval (montant en dessous de la limite) ===
    if (selectedInvoice.total <= autoApproveLimit) {
      finalStatus = WorkflowStatus.VALIDATED;
      notificationNeeded = false;
      
      updatedInvoice = addHistoryEntry(
        { 
            ...selectedInvoice, 
            status: finalStatus,
            externalReference: proformaInput,
            proformaReference: proformaRef,
            reference: newReference,
            type: newType,
            approvedBy: 'System Auto-Approval',
            approvedAt: new Date().toISOString(),
            currentApprovalLevel: 999, // Marque comme auto-approuvé
            approvalHistory: []
        },
        'VALIDATED',
        `Document auto-approved and validated (below $${autoApproveLimit} threshold). Reference: ${newReference}`
      );
      
      console.log('🔐 [APPROVAL] AUTO-APPROVED: Amount below threshold');
      showNotification(`Document auto-approved (below $${autoApproveLimit} threshold)`, "success");
      
    } else {
      // === CAS 2: Approbation manuelle requise - Trouver les règles applicables ===
      
      // Filtrer les règles applicables basées sur le seuil ET trier par niveau
      const matchingRules = applicableRules
        .filter(r => selectedInvoice.total > r.threshold)
        .sort((a, b) => (a.level || 1) - (b.level || 1)); // Trier par niveau croissant

      if (matchingRules.length === 0) {
        showNotification("❌ Aucune règle d'approbation trouvée pour ce montant.", "error");
        console.error('🔐 [APPROVAL] BLOCKED: No matching rules for amount:', selectedInvoice.total);
        return;
      }

      console.log('🔐 [APPROVAL] Found matching rules:', matchingRules.map(r => ({
        level: r.level,
        role: r.role,
        threshold: r.threshold
      })));

      // Déterminer le prochain niveau d'approbation
      const currentLevel = selectedInvoice.currentApprovalLevel || 0;
      const nextLevel = currentLevel + 1;
      const nextRule = matchingRules.find(r => (r.level || 1) === nextLevel);

      if (!nextRule) {
        showNotification("❌ Erreur: Niveau d'approbation invalide dans la configuration.", "error");
        console.error('🔐 [APPROVAL] BLOCKED: No rule found for next level:', nextLevel);
        return;
      }

      console.log('🔐 [APPROVAL] Next approval level:', {
        currentLevel,
        nextLevel,
        nextRule: { role: nextRule.role, threshold: nextRule.threshold }
      });

      // IMPORTANT: La soumission (currentLevel=0) n'est PAS une approbation
      // On ne doit ajouter dans l'historique QUE si l'utilisateur actuel approuve réellement
      // Pour l'instant, on crée juste le statut PENDING_APPROVAL et la notification
      
      // Check if this is the last approval level
      const maxLevel = Math.max(...matchingRules.map(r => r.level || 1));
      
      // Pour la SOUMISSION initiale (currentLevel=0), on crée toujours une notification
      // même si c'est le seul niveau requis
      if (currentLevel === 0) {
        // === SOUMISSION INITIALE -> Créer notification pour le niveau 1 ===
        finalStatus = WorkflowStatus.PENDING_APPROVAL;
        notificationNeeded = true;
        
        updatedInvoice = addHistoryEntry(
          { 
              ...selectedInvoice, 
              status: finalStatus,
              externalReference: proformaInput,
              proformaReference: proformaRef,
              reference: newReference,
              type: newType,
              currentApprovalLevel: 0, // Reste à 0 jusqu'à la première approbation
              approvalHistory: [] // Pas d'approbation encore
          },
          'SUBMITTED',
          `Document submitted for approval by ${currentUser?.name}. Awaiting Level 1 approval by ${nextRule.role}.`
        );
        
        console.log('🔐 [APPROVAL] ⏳ SUBMITTED: Awaiting first level approval');
        showNotification(`Document submitted. Awaiting approval from ${nextRule.role}`, "info");
        
      } else {
        // === APPROBATION D'UN NIVEAU (currentLevel > 0) ===
        const isLastLevel = nextLevel >= maxLevel;
        const approvalHistory = selectedInvoice.approvalHistory || [];
        const newApprovalEntry = {
          level: nextLevel,
          approvedBy: currentUser?.name || 'Unknown User',
          approvedById: currentUser?.id || '',
          approvedAt: new Date().toISOString(),
          ruleId: nextRule.id
        };
        approvalHistory.push(newApprovalEntry);

        console.log('🔐 [APPROVAL] Level check:', {
          nextLevel,
          maxLevel,
          isLastLevel,
          comparison: `${nextLevel} >= ${maxLevel} = ${nextLevel >= maxLevel}`,
          matchingRulesCount: matchingRules.length
        });

        if (isLastLevel) {
          // ALL APPROVALS COMPLETE -> VALIDATED
          console.log('🔐 [APPROVAL] ✅✅✅ ENTERING LAST LEVEL BLOCK - Setting finalStatus to VALIDATED');
          finalStatus = WorkflowStatus.VALIDATED;
          notificationNeeded = false;
          
          updatedInvoice = addHistoryEntry(
            { 
                ...selectedInvoice, 
                status: finalStatus,
                externalReference: proformaInput,
                proformaReference: proformaRef,
                reference: newReference,
                type: newType,
                approvedBy: currentUser?.name || 'Unknown User',
                approvedAt: new Date().toISOString(),
                currentApprovalLevel: nextLevel,
                approvalHistory
            },
            'VALIDATED',
            `Document fully approved (Level ${nextLevel}/${maxLevel}) and validated. Reference: ${newReference}`
          );
          
          console.log('🔐 [APPROVAL] ✅ FULLY APPROVED: All levels completed');
          showNotification(`Document fully approved and validated!`, "success");
          
        } else {
          // APPROBATION PARTIELLE -> Passer au niveau suivant
          finalStatus = WorkflowStatus.PENDING_APPROVAL;
          notificationNeeded = true;
          
          const nextLevelRule = matchingRules.find(r => (r.level || 1) === nextLevel + 1);
          
          updatedInvoice = addHistoryEntry(
            { 
                ...selectedInvoice, 
                status: finalStatus,
                externalReference: proformaInput,
                proformaReference: proformaRef,
                reference: newReference,
                type: newType,
                currentApprovalLevel: nextLevel,
              approvalHistory
          },
          'APPROVED',
          `Document approved at Level ${nextLevel}/${maxLevel} by ${currentUser?.name}. Pending Level ${nextLevel + 1} approval by ${nextLevelRule?.role}.`
        );
        
        console.log('🔐 [APPROVAL] ⏳ PARTIAL APPROVAL: Waiting for next level');
        showNotification(`Approved at Level ${nextLevel}. Waiting for Level ${nextLevel + 1} (${nextLevelRule?.role})`, "warning");
        }
      }
    }

    // === CREATE NOTIFICATION FOR NEXT LEVEL (if needed) ===
    if (notificationNeeded) {
      console.log('🔔 [NOTIFICATION] Creating notification...', { notificationNeeded });
      
      const isPurchaseOrder = selectedInvoice.type === 'ORDER';
      // Use different rules for Purchase Orders vs Sales Invoices
      const applicableRules = isPurchaseOrder ? workflowSettings.purchaseRules : workflowSettings.rules;
      
      // CRITICAL: Don't create notifications if no rules are configured for this document type
      if (!applicableRules || applicableRules.length === 0) {
        console.log('⚠️ [NOTIFICATION] No workflow rules configured for', isPurchaseOrder ? 'Purchase Orders' : 'Sales Invoices');
        console.log('⚠️ [NOTIFICATION] Skipping notification creation');
        return; // Exit early - no notifications should be created
      }
      
      const matchingRules = applicableRules
        .filter(r => selectedInvoice.total > r.threshold)
        .sort((a, b) => (a.level || 1) - (b.level || 1));
      
      const nextLevel = (updatedInvoice.currentApprovalLevel || 0) + 1;
      const nextRule = matchingRules.find(r => (r.level || 1) === nextLevel);

      console.log('🔔 [NOTIFICATION] Looking for rule at level', nextLevel, ':', { 
        found: !!nextRule,
        nextRule: nextRule ? { role: nextRule.role, approverId: nextRule.approverId } : null
      });

      if (nextRule) {
        const notification: ApprovalNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          tenantId: updatedInvoice.tenantId,
          invoiceId: updatedInvoice.id,
          invoiceReference: newReference,
          invoiceType: newType,
          partnerName: updatedInvoice.partnerName,
          amount: updatedInvoice.total,
          currency: updatedInvoice.currency,
          submittedBy: currentUser?.name || 'Unknown User',
          submittedAt: new Date().toISOString(),
          message: `Approval Level ${nextLevel} required: Please review and approve this ${newType.toLowerCase()} for ${updatedInvoice.partnerName}`,
          assignedToUserId: nextRule.approverId,
          assignedToRole: nextRule.role,
          workflowRuleId: nextRule.id
        };
        
        // 💾 Save notification to database
        try {
          console.log('🔔 [NOTIFICATION] Calling API to create notification...', {
            invoiceId: notification.invoiceId,
            assignedToUserId: notification.assignedToUserId,
            assignedToRole: notification.assignedToRole
          });
          
          const savedNotification = await notificationsAPI.create({
            invoiceId: notification.invoiceId,
            invoiceReference: notification.invoiceReference,
            invoiceType: notification.invoiceType,
            partnerName: notification.partnerName,
            amount: notification.amount,
            currency: notification.currency,
            submittedBy: notification.submittedBy,
            submittedAt: notification.submittedAt,
            message: notification.message,
            assignedToUserId: notification.assignedToUserId,
            assignedToRole: notification.assignedToRole,
            workflowRuleId: notification.workflowRuleId
          });
          
          // Update state with saved notification
          setApprovalNotifications([...approvalNotifications, savedNotification]);
          
          console.log('✅ [APPROVAL] Notification saved to DB for Level', nextLevel, ':', {
            userId: nextRule.approverId,
            role: nextRule.role
          });
        } catch (error) {
          console.error('❌ Failed to save notification:', error);
          // Still add to state for immediate UI feedback
          setApprovalNotifications([...approvalNotifications, notification]);
        }
      }
    }
    
    // === UPDATE INVOICE IN DB AND STATE ===
    try {
      console.log('📤 [SAVE] Preparing to save invoice to database...');
      
      // Save to database first - only send fields that exist in backend
      await invoicesAPI.update(selectedInvoice.id, {
        status: updatedInvoice.status,
        externalReference: updatedInvoice.externalReference,
        reference: updatedInvoice.reference,
        draftReference: draftReference, // Save original DRAFT reference
        type: updatedInvoice.type,
        currentApprovalLevel: updatedInvoice.currentApprovalLevel,
        approvalHistory: updatedInvoice.approvalHistory, // Important: Persist approval history
        history: updatedInvoice.history
      });
      
      console.log('✅ [SAVE] Invoice saved to database successfully with status:', updatedInvoice.status);
      
      // Update local state
      setInvoices(invoices.map(inv => inv.id === selectedInvoice.id ? updatedInvoice : inv));
      setSelectedInvoice(updatedInvoice);
      setShowApprovalModal(false);
      
      console.log('✅ [STATE] Local state updated successfully');
      
      // === AUTO-ACTIONS FOR VALIDATED INVOICES (LAST APPROVAL ONLY) ===
      console.log('🔐 [CHECK] Checking if payment should be created...');
      console.log('🔐 [CHECK] finalStatus:', finalStatus);
      console.log('🔐 [CHECK] WorkflowStatus.VALIDATED:', WorkflowStatus.VALIDATED);
      console.log('🔐 [CHECK] Are they equal?', finalStatus === WorkflowStatus.VALIDATED);
      
      if (finalStatus === WorkflowStatus.VALIDATED) {
        console.log('🔐 [PAYMENT] ✅ Condition met! Creating payment - All approvals completed');
        console.log('🔐 [PAYMENT] Invoice for payment:', {
          id: updatedInvoice.id,
          reference: updatedInvoice.reference,
          total: updatedInvoice.total,
          currency: updatedInvoice.currency
        });
        
        try {
          await createPendingPayment(updatedInvoice);
          console.log('✅ [PAYMENT] Payment created successfully');
        } catch (paymentError) {
          console.error('❌ [PAYMENT] Error creating payment:', paymentError);
          // Don't fail the whole approval if payment creation fails
        }
        
        try {
          createDeliveryNote(updatedInvoice);
          console.log('✅ [DELIVERY] Delivery note created successfully');
        } catch (deliveryError) {
          console.error('❌ [DELIVERY] Error creating delivery note:', deliveryError);
          // Don't fail the whole approval if delivery note creation fails
        }
      } else {
        console.log('🔐 [PAYMENT] ❌ Skipping payment creation - More approvals needed');
        console.log('🔐 [PAYMENT] Current status:', finalStatus, '!== VALIDATED');
      }
      
      // Show success notification
      const levelText = finalStatus === WorkflowStatus.VALIDATED ? 'fully approved' : `approved at level ${updatedInvoice.currentApprovalLevel}`;
      showNotification(`Document ${levelText}!`, 'success');
      
    } catch (error: any) {
      console.error('❌ [SAVE] Failed to save invoice:', error);
      console.error('❌ [SAVE] Error details:', {
        message: error?.message,
        response: error?.response?.data,
        status: error?.response?.status
      });
      showNotification('Erreur lors de la sauvegarde de la facture', 'error');
    }
  };

  const confirmRejection = async () => {
    // Simply call the new handler
    await handleRejectInvoice();
  };

  // --- IMPORT/EXPORT FUNCTIONS ---

  const downloadTemplate = async () => {
    const XLSX = await loadXLSX();
    const isSales = activeTab === 'SALES';
    const docType = isSales ? 'Invoice' : 'Purchase Order';

    const headers = [
      'Partner Name',
      'Partner Tax ID',
      'Date (YYYY-MM-DD)',
      'Due Date (YYYY-MM-DD)',
      'Currency (USD/EUR/CDF)',
      'Payment Method (CASH/BANK_TRANSFER/MOBILE_MONEY/CARD/CHEQUE)',
      'Product SKU',
      'Product Name',
      'Quantity',
      'Unit Price',
      'Notes',
    ];

    const exampleRow = {
      [headers[0]]: 'Example Corp',
      [headers[1]]: 'TAX-12345',
      [headers[2]]: '2025-12-05',
      [headers[3]]: '2025-12-31',
      [headers[4]]: 'USD',
      [headers[5]]: 'BANK_TRANSFER',
      [headers[6]]: 'SKU-001',
      [headers[7]]: 'Sample Product',
      [headers[8]]: 10,
      [headers[9]]: 100,
      [headers[10]]: 'Example notes here',
    };
    const emptyRow = Object.fromEntries(headers.map(h => [h, '']));

    const ws = XLSX.utils.json_to_sheet([exampleRow, emptyRow], { header: headers });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `${docType}_Template_${new Date().toISOString().split('T')[0]}.xlsx`);

    showNotification(`${docType} template downloaded successfully!`);
  };

  // Export filtered list to Excel (.xlsx)
  const handleExportCSV = async () => {
    const XLSX = await loadXLSX();
    const rows = filteredList.map(inv => ({
      Reference: inv.reference ?? '',
      Type: inv.type ?? '',
      Partner: inv.partnerName ?? '',
      Date: inv.date ?? '',
      'Due Date': inv.dueDate ?? '',
      Status: inv.status ?? '',
      Subtotal: Number(inv.subtotal ?? 0),
      Tax: Number(inv.taxAmount ?? 0),
      Total: Number(inv.total ?? 0),
      Currency: inv.currency ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeTab === 'SALES' ? 'Invoices' : 'Orders');
    const docType = activeTab === 'SALES' ? 'invoices' : 'orders';
    XLSX.writeFile(wb, `${docType}_export_${new Date().toISOString().split('T')[0]}.xlsx`);

    showNotification(`${filteredList.length} ${activeTab === 'SALES' ? 'invoices' : 'orders'} exported successfully!`);
  };

  const handleImportCSV = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let text: string;
        if (isExcel) {
          // Convert Excel workbook's first sheet to CSV text so the parser below stays unchanged
          const XLSX = await loadXLSX();
          const data = e.target?.result as ArrayBuffer;
          const wb = XLSX.read(data, { type: 'array' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          text = XLSX.utils.sheet_to_csv(firstSheet);
        } else {
          text = e.target?.result as string;
        }
        const lines = text.split('\n').filter(line => line.trim());
        
        if (lines.length < 2) {
          showNotification('CSV file is empty or invalid', 'error');
          return;
        }
        
        // Skip header row
        const dataLines = lines.slice(1);
        const importedInvoices: Invoice[] = [];
        let successCount = 0;
        let errorCount = 0;
        
        // Group rows by partner (multiple products can belong to same invoice)
        const invoiceGroups = new Map<string, any[]>();
        
        dataLines.forEach((line, index) => {
          if (!line.trim()) return;
          
          const values = line.split(',').map(v => v.trim().replace(/^["']|["']$/g, ''));
          
          if (values.length < 11) {
            console.warn(`Row ${index + 2}: Insufficient columns`);
            errorCount++;
            return;
          }
          
          const [
            partnerName, partnerTaxId, date, dueDate, currency,
            paymentMethod, productSKU, productName, quantity, unitPrice, notes
          ] = values;
          
          // Validation
          if (!partnerName || !date || !productSKU) {
            console.warn(`Row ${index + 2}: Missing required fields`);
            errorCount++;
            return;
          }
          
          const key = `${partnerName}-${date}-${dueDate}`;
          if (!invoiceGroups.has(key)) {
            invoiceGroups.set(key, []);
          }
          
          invoiceGroups.get(key)!.push({
            partnerName, partnerTaxId, date, dueDate, currency: currency || 'USD',
            paymentMethod: paymentMethod || 'BANK_TRANSFER',
            productSKU, productName, quantity: parseFloat(quantity) || 1,
            unitPrice: parseFloat(unitPrice) || 0, notes
          });
        });
        
        // Create invoices from groups (use for...of for async support)
        for (const [key, items] of invoiceGroups.entries()) {
          const firstItem = items[0];
          
          // Find or create partner
          let partner = tenantPartners.find(p => 
            p.name.toLowerCase() === firstItem.partnerName.toLowerCase() ||
            p.taxId === firstItem.partnerTaxId
          );
          
          if (!partner) {
            // Create new partner
            const newPartnerId = `partner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            partner = {
              id: newPartnerId,
              name: firstItem.partnerName,
              type: activeTab === 'SALES' ? PartnerType.CLIENT : PartnerType.SUPPLIER,
              email: '',
              phone: '',
              taxId: firstItem.partnerTaxId || '',
              address: { street: '', city: '', country: '', zip: '' },
              balance: 0,
              tenantId: activeTenantId // 🔒 Assign tenant for isolation
            };
            setPartners([...partners, partner]);
          }
          
          // Create invoice items (with async product creation)
          const invoiceItems: InvoiceItem[] = await Promise.all(items.map(async (item) => {
            // Find product by SKU
            let product = tenantProducts.find(p => p.sku === item.productSKU);
            
            if (!product) {
              // Create new product if not found
              const newProductId = `prod-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
              // Create new product in database via API
              const newProductData = {
                sku: item.productSKU,
                name: item.productName || item.productSKU,
                unit: item.unit || 'unit',
                stockLevel: 0,
                minStock: 0,
                priceDetails: {
                  cost: item.unitPrice,
                  selling: item.unitPrice
                }
              };
              
              try {
                product = await productsAPI.create(newProductData);
                console.log('✅ Auto-created product from CSV:', product.name);
              } catch (error) {
                console.error('❌ Failed to auto-create product:', error);
                // Fallback to temp product if API fails
                product = {
                  id: newProductId,
                  ...newProductData,
                  tenantId: activeTenantId
                };
              }
            }
            
            return {
              id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
              productId: product.id,
              productName: product.name,
              sku: product.sku,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.quantity * item.unitPrice
            };
          }));
          
          // Calculate totals
          const subtotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);
          const defaultTaxRate = activeTab === 'SALES' ? 16 : 0; // 16% for sales, 0% for purchases
          const taxAmount = subtotal * (defaultTaxRate / 100);
          const total = subtotal + taxAmount;
          
          // Create invoice
          const newInvoice: Invoice = {
            id: `inv-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            reference: `DRAFT-${new Date().getFullYear()}-${Math.floor(Math.random() * 10000)}`,
            type: activeTab === 'SALES' ? 'INVOICE' : 'ORDER',
            partnerId: partner.id,
            partnerName: partner.name,
            date: firstItem.date,
            dueDate: firstItem.dueDate || firstItem.date,
            items: invoiceItems,
            subtotal,
            taxRate: defaultTaxRate,
            taxAmount,
            total,
            status: WorkflowStatus.DRAFT,
            currency: firstItem.currency as Currency,
            paymentMethod: firstItem.paymentMethod as any,
            notes: firstItem.notes,
            tenantId: activeTenantId, // 🔒 Assign tenant for isolation
            history: [{
              id: `hist-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: 'CREATED',
              userName: currentUser?.name || 'Unknown User',
              userRole: currentUser?.role || 'Unknown Role',
              details: 'Document created from CSV import'
            }],
            createdBy: currentUser?.id, // Use user ID for foreign key
            createdAt: new Date().toISOString()
          };
          
          importedInvoices.push(newInvoice);
          successCount++;
        }
        
        // Add imported invoices via API
        if (importedInvoices.length > 0) {
          // Create each invoice via API
          for (const invoice of importedInvoices) {
            try {
              await invoicesAPI.create(invoice);
            } catch (error) {
              console.error('❌ Failed to import invoice:', invoice.reference, error);
              errorCount++;
            }
          }
          
          // Reload invoices and products from API after import
          await loadInvoicesFromAPI();
          await loadProductsFromAPI();
          
          showNotification(`Successfully imported ${successCount} ${activeTab === 'SALES' ? 'invoice(s)' : 'order(s)'}${errorCount > 0 ? ` (${errorCount} row(s) skipped)` : ''}`, 'success');
        } else {
          showNotification('No valid data found in CSV file', 'error');
        }
        
      } catch (error) {
        console.error('Import error:', error);
        showNotification('Error importing CSV file. Please check the format.', 'error');
      }
    };
    
    reader.onerror = () => {
      showNotification('Error reading file', 'error');
    };
    if (isExcel) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
    // Reset input
    event.target.value = '';
  };

  // --- RENDERERS ---

  return (
      <div className="relative">
        {/* Toast Notification */}
        {showToast && (
            <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full shadow-lg flex items-center gap-2 animate-in slide-in-from-top-4 fade-in transition-all ${
                showToast.type === 'success' ? 'bg-emerald-600 text-white' : 
                showToast.type === 'warning' ? 'bg-yellow-600 text-white' : 'bg-red-600 text-white'
            }`}>
                {showToast.type === 'success' ? <CheckCircle size={20} /> : showToast.type === 'warning' ? <Printer size={20} /> : <AlertCircle size={20} />}
                <span className="font-medium">{showToast.message}</span>
            </div>
        )}

        {/* Cancellation Dialog (Delete / Void / Credit Note) */}
        {cancelDialog && (() => {
          const { invoice: inv, mode } = cancelDialog;
          const cfg = mode === 'delete' ? {
            title: 'Supprimer le brouillon',
            intent: 'gray' as const,
            icon: Trash2,
            description: 'Ce brouillon sera supprimé définitivement. Cette action est irréversible.',
            requiresReason: false,
            cta: 'Supprimer',
          } : mode === 'void' ? {
            title: 'Annuler la facture (VOID)',
            intent: 'amber' as const,
            icon: XCircle,
            description: 'La facture restera visible dans les archives mais sera marquée ANNULÉE. Le stock sera restauré si nécessaire.',
            requiresReason: true,
            cta: 'Annuler la facture',
          } : {
            title: 'Émettre un avoir (note de crédit)',
            intent: 'red' as const,
            icon: Receipt,
            description: 'Un nouveau document (AVOIR) sera créé avec des montants négatifs. La facture originale sera marquée ANNULÉE mais reste archivée. Obligatoire pour toute facture payée ou déclarée DGI.',
            requiresReason: true,
            cta: 'Émettre l\'avoir',
          };

          const intentClasses = cfg.intent === 'red'
            ? { ring: 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400', btn: 'bg-red-600 hover:bg-red-700 focus:ring-red-500' }
            : cfg.intent === 'amber'
            ? { ring: 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400', btn: 'bg-amber-600 hover:bg-amber-700 focus:ring-amber-500' }
            : { ring: 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300', btn: 'bg-gray-700 hover:bg-gray-800 focus:ring-gray-500' };

          const Icon = cfg.icon;
          const reasonValid = !cfg.requiresReason || cancelReason.trim().length >= 3;
          const closeDialog = () => { if (!cancelSubmitting) setCancelDialog(null); };
          const presets = ['Erreur de tarification', 'Erreur sur le client', 'Retour marchandise', 'Litige client', 'Double facturation'];

          return (
            <div
              className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm"
              onClick={closeDialog}
            >
              <div
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg animate-in fade-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${intentClasses.ring}`}>
                      <Icon size={22} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">{cfg.title}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                        Facture <span className="font-mono font-semibold text-gray-700 dark:text-gray-200">{inv.reference}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={closeDialog}
                      disabled={cancelSubmitting}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 transition-colors"
                      aria-label="Fermer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">
                  {/* Invoice summary card */}
                  <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-4">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Client</p>
                        <p className="font-medium text-gray-900 dark:text-white truncate">{inv.partnerName}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Date</p>
                        <p className="font-medium text-gray-900 dark:text-white">{inv.date}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Statut</p>
                        <div className="mt-0.5"><StatusBadge status={inv.status} /></div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wide">Montant</p>
                        <p className="font-bold text-gray-900 dark:text-white">{formatCurrency(inv.total, inv.currency)}</p>
                      </div>
                    </div>
                    {inv.dgiStatus === 'NORMALIZED' && (
                      <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                        <Sparkles size={14} className="text-purple-500" />
                        <span>Déclarée à la DGI — un avoir est obligatoire.</span>
                      </div>
                    )}
                  </div>

                  {/* Explanation banner */}
                  <div className="flex gap-3 rounded-xl border border-gray-200 dark:border-gray-700 p-3 text-sm text-gray-600 dark:text-gray-300">
                    <AlertCircle size={18} className="flex-shrink-0 text-gray-400 mt-0.5" />
                    <p>{cfg.description}</p>
                  </div>

                  {/* Reason input */}
                  {cfg.requiresReason && (
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1.5">
                        Motif <span className="text-red-500">*</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {presets.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCancelReason(p)}
                            disabled={cancelSubmitting}
                            className="px-2.5 py-1 text-xs rounded-full border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-40"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        rows={3}
                        maxLength={500}
                        placeholder="Expliquez brièvement la raison (min. 3 caractères)…"
                        disabled={cancelSubmitting}
                        className="w-full px-3 py-2 rounded-lg border-2 border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all resize-none disabled:opacity-50"
                        autoFocus
                      />
                      <div className="flex justify-between text-xs mt-1">
                        <span className={cancelReason.trim().length > 0 && cancelReason.trim().length < 3 ? 'text-red-500' : 'text-gray-400'}>
                          {cancelReason.trim().length < 3 ? 'Minimum 3 caractères' : '✓ Motif valide'}
                        </span>
                        <span className="text-gray-400">{cancelReason.length}/500</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 rounded-b-2xl flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeDialog}
                    disabled={cancelSubmitting}
                    className="px-4 py-2 text-sm font-medium rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40 transition-colors"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={submitCancelDialog}
                    disabled={cancelSubmitting || !reasonValid}
                    className={`px-4 py-2 text-sm font-bold rounded-lg text-white shadow-sm transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${intentClasses.btn}`}
                  >
                    {cancelSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        Traitement…
                      </>
                    ) : (
                      <>
                        <Icon size={15} />
                        {cfg.cta}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 🧾 Debit Note Dialog (note de débit) */}
        {debitNoteDialog && (() => {
          const inv = debitNoteDialog.invoice;
          const reasonValid = debitNoteReason.trim().length >= 3 && debitNoteReason.length <= 500;
          const totals = debitNoteItems.reduce((acc, it) => {
            const qty = Math.abs(Number(it.quantity) || 0);
            const up = Number(it.unitPrice) || 0;
            const tax = Number(it.taxRate) || 0;
            const sub = qty * up;
            acc.subtotal += sub;
            acc.tax += sub * (tax / 100);
            return acc;
          }, { subtotal: 0, tax: 0 });
          const total = totals.subtotal + totals.tax;
          const closeDN = () => { if (!debitNoteSubmitting) setDebitNoteDialog(null); };
          return (
            <div
              className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-150"
              onClick={(e) => { if (e.target === e.currentTarget) closeDN(); }}
            >
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-emerald-200 dark:border-emerald-900">
                {/* Header */}
                <div className="p-5 border-b border-gray-200 dark:border-gray-700 bg-emerald-50/60 dark:bg-emerald-900/10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                        <FileText size={20} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Émettre une note de débit</h3>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                          Correction de la facture <span className="font-mono font-semibold">{inv.reference}</span>. Un nouveau document (ND) sera créé, lié à l'originale.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={closeDN}
                      disabled={debitNoteSubmitting}
                      className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 disabled:opacity-40 transition-colors"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4 overflow-y-auto">
                  {/* Reason */}
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1 uppercase tracking-wide">
                      Motif de la correction <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={debitNoteReason}
                      onChange={(e) => setDebitNoteReason(e.target.value.slice(0, 500))}
                      rows={2}
                      placeholder="Ex : Correction du prix unitaire et ajustement des quantités"
                      className="w-full border-2 border-gray-200 dark:border-gray-600 rounded-lg p-3 bg-white dark:bg-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none transition-all"
                      disabled={debitNoteSubmitting}
                    />
                    <div className="flex justify-between text-xs mt-1">
                      <span className={debitNoteReason.trim().length > 0 && debitNoteReason.trim().length < 3 ? 'text-red-500' : 'text-gray-400'}>
                        {debitNoteReason.trim().length < 3 ? 'Minimum 3 caractères' : '✓ Motif valide'}
                      </span>
                      <span className="text-gray-400">{debitNoteReason.length}/500</span>
                    </div>
                  </div>

                  {/* Items editor */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wide">
                        Articles corrigés
                      </label>
                      <button
                        type="button"
                        onClick={() => setDebitNoteItems([...debitNoteItems, { description: '', quantity: 1, unit: 'pcs', unitPrice: 0, taxRate: 0 }])}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
                        disabled={debitNoteSubmitting}
                      >
                        + Ajouter une ligne
                      </button>
                    </div>
                    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-gray-900/50 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          <tr>
                            <th className="px-2 py-2 text-left">Description</th>
                            <th className="px-2 py-2 text-right w-16">Qté</th>
                            <th className="px-2 py-2 text-right w-24">Prix U.</th>
                            <th className="px-2 py-2 text-right w-16">TVA %</th>
                            <th className="px-2 py-2 text-right w-24">Total</th>
                            <th className="px-1 py-2 w-8"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {debitNoteItems.map((it, idx) => {
                            const qty = Math.abs(Number(it.quantity) || 0);
                            const up = Number(it.unitPrice) || 0;
                            const tr = Number(it.taxRate) || 0;
                            const lineTotal = qty * up * (1 + tr / 100);
                            return (
                              <tr key={idx} className="border-t border-gray-200 dark:border-gray-700">
                                <td className="px-2 py-1">
                                  <input
                                    type="text"
                                    value={it.description}
                                    onChange={(e) => {
                                      const copy = [...debitNoteItems];
                                      copy[idx] = { ...copy[idx], description: e.target.value };
                                      setDebitNoteItems(copy);
                                    }}
                                    className="w-full px-2 py-1 border border-gray-200 dark:border-gray-600 rounded bg-white dark:bg-gray-900 dark:text-white text-sm"
                                    disabled={debitNoteSubmitting}
                                  />
                                </td>
                                <td className="px-2 py-1">
                                  <input
                                    type="number" min="0" step="1"
                                    value={it.quantity}
                                    onChange={(e) => {
                                      const copy = [...debitNoteItems];
                                      copy[idx] = { ...copy[idx], quantity: Number(e.target.value) };
                                      setDebitNoteItems(copy);
                                    }}
                                    className="w-full px-2 py-1 border border-gray-200 dark:border-gray-600 rounded bg-white dark:bg-gray-900 dark:text-white text-right text-sm"
                                    disabled={debitNoteSubmitting}
                                  />
                                </td>
                                <td className="px-2 py-1">
                                  <input
                                    type="number" min="0" step="0.01"
                                    value={it.unitPrice}
                                    onChange={(e) => {
                                      const copy = [...debitNoteItems];
                                      copy[idx] = { ...copy[idx], unitPrice: Number(e.target.value) };
                                      setDebitNoteItems(copy);
                                    }}
                                    className="w-full px-2 py-1 border border-gray-200 dark:border-gray-600 rounded bg-white dark:bg-gray-900 dark:text-white text-right text-sm"
                                    disabled={debitNoteSubmitting}
                                  />
                                </td>
                                <td className="px-2 py-1">
                                  <input
                                    type="number" min="0" step="0.1"
                                    value={it.taxRate}
                                    onChange={(e) => {
                                      const copy = [...debitNoteItems];
                                      copy[idx] = { ...copy[idx], taxRate: Number(e.target.value) };
                                      setDebitNoteItems(copy);
                                    }}
                                    className="w-full px-2 py-1 border border-gray-200 dark:border-gray-600 rounded bg-white dark:bg-gray-900 dark:text-white text-right text-sm"
                                    disabled={debitNoteSubmitting}
                                  />
                                </td>
                                <td className="px-2 py-1 text-right font-medium text-gray-900 dark:text-white">
                                  {formatCurrency(lineTotal, inv.currency)}
                                </td>
                                <td className="px-1 py-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setDebitNoteItems(debitNoteItems.filter((_, i) => i !== idx))}
                                    className="text-gray-400 hover:text-red-600 p-1"
                                    disabled={debitNoteSubmitting}
                                    title="Supprimer"
                                  >
                                    <X size={14} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                          {debitNoteItems.length === 0 && (
                            <tr>
                              <td colSpan={6} className="px-2 py-4 text-center text-xs text-gray-500">
                                Aucun article — cliquez sur « Ajouter une ligne ».
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Totals */}
                  <div className="flex justify-end">
                    <div className="w-72 space-y-1 text-sm">
                      <div className="flex justify-between text-gray-600 dark:text-gray-300">
                        <span>Sous-total</span>
                        <span className="font-mono">{formatCurrency(totals.subtotal, inv.currency)}</span>
                      </div>
                      <div className="flex justify-between text-gray-600 dark:text-gray-300">
                        <span>TVA</span>
                        <span className="font-mono">{formatCurrency(totals.tax, inv.currency)}</span>
                      </div>
                      <div className="flex justify-between border-t border-gray-200 dark:border-gray-700 pt-1 font-bold text-gray-900 dark:text-white">
                        <span>Total à refacturer</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300">{formatCurrency(total, inv.currency)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 rounded-b-2xl flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeDN}
                    disabled={debitNoteSubmitting}
                    className="px-4 py-2 text-sm font-medium rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={submitDebitNote}
                    disabled={debitNoteSubmitting || !reasonValid || debitNoteItems.length === 0}
                    className="px-4 py-2 text-sm font-bold rounded-lg text-white shadow-sm bg-emerald-600 hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {debitNoteSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        Création…
                      </>
                    ) : (
                      <>
                        <FileText size={15} />
                        Émettre la note de débit
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Approval Modal */}
        {showApprovalModal && (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Submit for Approval</h3>
                        <button onClick={() => setShowApprovalModal(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                            <X size={20} />
                        </button>
                    </div>
                    
                    <div className="mb-4 text-sm text-gray-500">
                        <p className="mb-2">This action will:</p>
                        <ul className="list-disc pl-5 space-y-1">
                            <li>Transform this draft into a final <strong>{selectedInvoice?.type === 'ORDER' ? 'Purchase Order' : 'Invoice'}</strong>.</li>
                            <li>Generate a permanent reference number (e.g. {selectedInvoice?.type === 'ORDER' ? (docSettings.orderPrefix?.replace(/-$/, '') || 'ORD') : (docSettings.invoicePrefix?.replace(/-$/, '') || 'INV')}-2024-...).</li>
                            <li>Link the {selectedInvoice?.type === 'ORDER' ? "supplier's proforma invoice reference" : "client's PO number"} provided below.</li>
                        </ul>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            {selectedInvoice?.type === 'ORDER' ? (
                                <>Supplier Proforma Invoice Reference <span className="text-red-500">*</span></>
                            ) : (
                                <>Client PO Reference / Number <span className="text-red-500">*</span></>
                            )}
                        </label>
                        <input 
                            type="text" 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                            placeholder={selectedInvoice?.type === 'ORDER' ? "e.g. PRF-SUPPLIER-2024-001" : "e.g. PO-2024-001"}
                            value={proformaInput}
                            onChange={(e) => setProformaInput(e.target.value)}
                            autoFocus
                        />
                        {selectedInvoice?.type === 'ORDER' && (
                            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                                💡 Enter the proforma invoice reference provided by your supplier
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-3">
                        <button 
                            onClick={() => setShowApprovalModal(false)}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={confirmApproval}
                            className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm"
                        >
                            {selectedInvoice?.type === 'ORDER' ? 'Generate PO & Submit' : 'Generate Invoice & Submit'}
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* Rejection Modal */}
        {showRejectionModal && (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6 animate-in fade-in zoom-in duration-200">
                    <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-2">
                            <div className="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center">
                                <X size={20} className="text-red-600" />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Reject Document</h3>
                        </div>
                        <button onClick={() => setShowRejectionModal(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                            <X size={20} />
                        </button>
                    </div>
                    
                    <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
                        <p className="mb-3">Please provide a reason for rejecting this document. The document will be returned to <strong className="text-gray-900 dark:text-white">DRAFT</strong> status.</p>
                        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
                            <p className="text-red-800 dark:text-red-400 font-medium text-xs">
                                ⚠️ This action will be recorded in the document history for audit purposes.
                            </p>
                        </div>
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Reason for Rejection <span className="text-red-500">*</span>
                        </label>
                        <textarea 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none resize-none"
                            placeholder="e.g., Missing supporting documents, incorrect amounts, policy violation..."
                            value={rejectionNote}
                            onChange={(e) => setRejectionNote(e.target.value)}
                            rows={4}
                            autoFocus
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {rejectionNote.length} / 500 characters
                        </p>
                    </div>

                    <div className="flex justify-end gap-3">
                        <button 
                            onClick={() => setShowRejectionModal(false)}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={confirmRejection}
                            disabled={!rejectionNote.trim()}
                            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed rounded-lg shadow-sm flex items-center gap-2"
                        >
                            <X size={16} /> Confirm Rejection
                        </button>
                    </div>
                </div>
            </div>
        )}

      {/* 1. LIST VIEW */}
      {view === 'LIST' && (
      <div className="space-y-6">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{t('invoices.title')}</h1>
            <p className="text-xs md:text-sm text-gray-500">{t('invoices.subtitle', 'Manage sales invoices and purchase orders')}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            {/* Create/import buttons - Hidden in Normalized Invoices tab */}
            {activeTab !== 'NORMALIZED' && (
              <>
                {/* Download Template Button */}
                <button 
                  onClick={downloadTemplate}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors shadow-sm font-medium text-sm md:text-base text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700 min-h-[44px]"
                >
                  <ExcelIcon size={18} />
                  <span className="hidden sm:inline">Download Excel Template</span>
                  <span className="sm:hidden">Template</span>
                </button>
                
                {/* Import CSV Button */}
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors shadow-sm font-medium text-sm md:text-base text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700 cursor-pointer min-h-[44px]">
                  <ExcelIcon size={18} />
                  <span className="hidden sm:inline">Import Excel</span>
                  <span className="sm:hidden">Import</span>
                  <input 
                    type="file" 
                    accept=".csv,.xlsx,.xls" 
                    onChange={handleImportCSV}
                    className="hidden"
                  />
                </label>
                
                {/* Export CSV Button */}
                <button 
                  onClick={handleExportCSV}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors shadow-sm font-medium text-sm md:text-base text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700 min-h-[44px]"
                  title={`Export ${activeTab === 'SALES' ? 'Invoices' : 'Orders'} to Excel`}
                >
                  <ExcelIcon size={18} />
                  <span className="hidden sm:inline">Export Excel</span>
                  <span className="sm:hidden">Export</span>
                </button>
                
                {/* Create New Button */}
                <button 
                  onClick={handleCreateNew}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors shadow-sm font-medium text-sm md:text-base text-white min-h-[44px] ${activeTab === 'SALES' ? 'bg-primary-600 hover:bg-primary-700' : 'bg-orange-600 hover:bg-orange-700'}`}
                >
                  <Plus size={18} />
                  {activeTab === 'SALES' ? t('invoices.new') : t('invoices.newOrder')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* TABS */}
        <div className="flex border-b border-gray-200 dark:border-gray-700 overflow-x-auto scrollbar-hide">
            <button 
                onClick={() => setActiveTab('SALES')}
                className={`flex items-center gap-2 px-4 md:px-6 py-3 border-b-2 font-medium text-xs md:text-sm transition-colors whitespace-nowrap ${
                    activeTab === 'SALES' 
                    ? 'border-primary-600 text-primary-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
            >
                <FileText size={18} /> 
                <span className="hidden sm:inline">Sales (Invoices)</span>
                <span className="sm:hidden">Sales</span>
            </button>
            <button 
                onClick={() => setActiveTab('PURCHASES')}
                className={`flex items-center gap-2 px-4 md:px-6 py-3 border-b-2 font-medium text-xs md:text-sm transition-colors whitespace-nowrap ${
                    activeTab === 'PURCHASES' 
                    ? 'border-orange-600 text-orange-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
            >
                <ShoppingCart size={18} /> 
                <span className="hidden sm:inline">Purchases (Orders)</span>
                <span className="sm:hidden">Purchases</span>
            </button>
            <button 
                onClick={() => setActiveTab('NORMALIZED')}
                className={`flex items-center gap-2 px-4 md:px-6 py-3 border-b-2 font-medium text-xs md:text-sm transition-colors whitespace-nowrap ${
                    activeTab === 'NORMALIZED' 
                    ? 'border-blue-600 text-blue-600' 
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
            >
                <CheckCircle size={18} /> 
                <span className="hidden sm:inline">Normalized Invoices (DGI)</span>
                <span className="sm:hidden">Normalized</span>
            </button>
        </div>

        {/* STATS STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            <div className="bg-white dark:bg-gray-800 p-4 md:p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div className="flex-1 min-w-0">
                    <p className="text-xs md:text-sm text-gray-500 mb-2">Total Volume</p>
                    {stats.currencyTotals.length > 0 ? (
                      <div className="space-y-1">
                        {stats.currencyTotals.map(({ currency, amount }) => (
                          <div key={currency} className="flex items-baseline gap-2">
                            <h3 className="text-lg md:text-xl font-bold text-gray-900 dark:text-white truncate">
                              {amount.toLocaleString('en-US', { 
                                minimumFractionDigits: 2, 
                                maximumFractionDigits: 2 
                              })}
                            </h3>
                            <span className="text-xs md:text-sm font-semibold text-gray-600 dark:text-gray-400">
                              {currency}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <h3 className="text-xl md:text-2xl font-bold text-gray-400 dark:text-gray-600">0.00</h3>
                    )}
                </div>
                <div className={`p-2 md:p-3 rounded-lg flex-shrink-0 ${activeTab === 'SALES' ? 'bg-primary-50 text-primary-600' : 'bg-orange-50 text-orange-600'}`}>
                    {activeTab === 'SALES' ? <TrendingUp size={20} className="md:w-6 md:h-6" /> : <TrendingDown size={20} className="md:w-6 md:h-6" />}
                </div>
            </div>
             <div className="bg-white dark:bg-gray-800 p-4 md:p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div>
                    <p className="text-xs md:text-sm text-gray-500">Documents</p>
                    <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{stats.count}</h3>
                </div>
                <div className="p-2 md:p-3 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 flex-shrink-0">
                    <FileText size={20} className="md:w-6 md:h-6" />
                </div>
            </div>
            <div className="bg-white dark:bg-gray-800 p-4 md:p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm flex items-center justify-between">
                <div>
                    <p className="text-xs md:text-sm text-gray-500">Pending Approval</p>
                    <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{stats.pending}</h3>
                </div>
                <div className="p-2 md:p-3 rounded-lg bg-yellow-50 text-yellow-600 flex-shrink-0">
                    <Filter size={20} className="md:w-6 md:h-6" />
                </div>
            </div>
        </div>

        {/* LIST */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          {/* Modern Filter Bar */}
          <div className="p-4 md:p-6 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-br from-gray-50 to-white dark:from-gray-900/50 dark:to-gray-800">
            {/* Search Bars Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 mb-4">
              {/* Reference Search */}
              <div className="relative group">
                <Search className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={18} />
                <input 
                  type="text" 
                  placeholder={`Search ${activeTab === 'SALES' ? 'invoice' : 'PO'} reference...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 md:pl-12 pr-3 md:pr-4 py-2.5 md:py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-900 dark:text-white text-sm md:text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all placeholder:text-gray-400"
                />
              </div>
              
              {/* Partner Search */}
              <div className="relative group">
                <User className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={18} />
                <input 
                  type="text" 
                  placeholder={`Search ${activeTab === 'SALES' ? 'client' : 'supplier'} name...`}
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                  className="w-full pl-10 md:pl-12 pr-3 md:pr-4 py-2.5 md:py-3 border-2 border-gray-200 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-900 dark:text-white text-sm md:text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all placeholder:text-gray-400"
                />
              </div>
            </div>
            
            {/* Filters Row */}
            <div className="flex flex-wrap items-center gap-2 md:gap-3">
              <div className="flex items-center gap-2 text-xs md:text-sm text-gray-600 dark:text-gray-400 font-medium">
                <Filter size={14} className="md:w-4 md:h-4" />
                <span>Filters:</span>
              </div>
              
              {activeTab !== 'NORMALIZED' ? (
                <>
                  {/* Type Filter */}
                  <select 
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="px-3 md:px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white font-medium text-xs md:text-sm hover:border-primary-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all cursor-pointer min-h-[40px]"
                  >
                    <option value="ALL">📄 All Types</option>
                    {activeTab === 'SALES' ? (
                      <>
                        <option value="INVOICE">📋 Facture</option>
                        <option value="QUOTE">💬 Devis</option>
                        <option value="PROFORMA">📝 Proforma</option>
                        <option value="CREDIT_NOTE">🧾 Note de crédit</option>
                        <option value="DEBIT_NOTE">🟢 Note de débit</option>
                      </>
                    ) : (
                      <option value="ORDER">🛒 Commande d'achat</option>
                    )}
                  </select>
                  
                  {/* Status Filter */}
                  <select 
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 md:px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white font-medium text-xs md:text-sm hover:border-primary-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all cursor-pointer min-h-[40px]"
                  >
                    <option value="ALL">🔵 All Statuses</option>
                    <option value={WorkflowStatus.DRAFT}>⚪ Draft</option>
                    <option value={WorkflowStatus.PENDING_APPROVAL}>🟡 Pending Approval</option>
                    <option value={WorkflowStatus.VALIDATED}>🔵 Validated</option>
                    <option value={WorkflowStatus.PAID}>🟢 Paid</option>
                    <option value={WorkflowStatus.CANCELLED}>🔴 Cancelled</option>
                  </select>
                  
                  {/* Date Range Filters */}
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      placeholder="Start Date"
                      className="px-3 md:px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white font-medium text-xs md:text-sm hover:border-primary-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all min-h-[40px]"
                    />
                    <span className="text-gray-500 dark:text-gray-400">to</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      placeholder="End Date"
                      className="px-3 md:px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white font-medium text-xs md:text-sm hover:border-primary-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all min-h-[40px]"
                    />
                  </div>
                  
                  {/* Clear Filters Button */}
                  {(searchQuery || partnerSearch || typeFilter !== 'ALL' || statusFilter !== 'ALL' || startDate || endDate) && (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setPartnerSearch('');
                        setTypeFilter('ALL');
                        setStatusFilter('ALL');
                        setStartDate('');
                        setEndDate('');
                      }}
                      className="px-3 md:px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg font-medium text-xs md:text-sm hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex items-center gap-2 min-h-[40px]"
                    >
                      <X size={14} className="md:w-4 md:h-4" />
                      <span className="hidden sm:inline">Clear Filters</span>
                      <span className="sm:hidden">Clear</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {/* Normalization Status Filter (for NORMALIZED tab only) */}
                  <select
                    value={normalizationFilter}
                    onChange={(e) => setNormalizationFilter(e.target.value)}
                    className="px-3 md:px-4 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 dark:text-white font-medium text-xs md:text-sm hover:border-primary-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all cursor-pointer min-h-[40px]"
                  >
                    <option value="ALL">📋 All Invoices</option>
                    <option value="PENDING">⏳ Pending Normalization</option>
                    <option value="NORMALIZED">✅ Normalized</option>
                  </select>
                  
                  {normalizationFilter !== 'ALL' && (
                    <button
                      onClick={() => setNormalizationFilter('ALL')}
                      className="px-3 md:px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg font-medium text-xs md:text-sm hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors flex items-center gap-2 min-h-[40px]"
                    >
                      <X size={14} className="md:w-4 md:h-4" />
                      <span className="hidden sm:inline">Clear Filters</span>
                      <span className="sm:hidden">Clear</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            {activeTab !== 'NORMALIZED' ? (
              /* Regular invoices table for SALES and PURCHASES */
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-xs uppercase font-semibold tracking-wider border-b border-gray-100 dark:border-gray-700">
                    <th className="px-6 py-4">Reference</th>
                    <th className="px-6 py-4">Type</th>
                    <th className="px-6 py-4">{activeTab === 'SALES' ? 'Client' : 'Supplier'}</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Amount</th>
                    <th className="px-6 py-4 text-center">Actions</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {filteredList.map((inv) => {
                  const linkedCN = inv.cancelledByCreditNoteId
                    ? tenantInvoices.find(x => x.id === inv.cancelledByCreditNoteId)
                    : null;
                  const linkedDN = inv.correctedByDebitNoteId
                    ? tenantInvoices.find(x => x.id === inv.correctedByDebitNoteId)
                    : null;
                  const parentOfCN = inv.type === 'CREDIT_NOTE' && inv.creditNoteOf
                    ? tenantInvoices.find(x => x.id === inv.creditNoteOf)
                    : null;
                  const parentOfDN = inv.type === 'DEBIT_NOTE' && inv.debitNoteOf
                    ? tenantInvoices.find(x => x.id === inv.debitNoteOf)
                    : null;
                  const rowTint =
                    inv.type === 'CREDIT_NOTE' ? 'bg-red-50/40 dark:bg-red-900/10' :
                    inv.type === 'DEBIT_NOTE'  ? 'bg-emerald-50/40 dark:bg-emerald-900/10' : '';
                  const canCreateDebitNote =
                    inv.type === 'INVOICE' &&
                    inv.status === WorkflowStatus.CANCELLED &&
                    !!inv.cancelledByCreditNoteId &&
                    !inv.correctedByDebitNoteId;
                  return (
                  <tr key={inv.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group ${rowTint}`}>
                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono">{inv.reference}</span>
                        {/* Linked documents chips */}
                        {(linkedCN || linkedDN || parentOfCN || parentOfDN) && (
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            {linkedCN && (
                              <button
                                type="button"
                                onClick={() => viewInvoice(linkedCN)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
                                title="Voir l'avoir"
                              >
                                ↩ Annulée par {linkedCN.reference}
                              </button>
                            )}
                            {linkedDN && (
                              <button
                                type="button"
                                onClick={() => viewInvoice(linkedDN)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800"
                                title="Voir la note de débit"
                              >
                                ↪ Corrigée par {linkedDN.reference}
                              </button>
                            )}
                            {parentOfCN && (
                              <button
                                type="button"
                                onClick={() => viewInvoice(parentOfCN)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600"
                                title="Voir la facture annulée"
                              >
                                Annule {parentOfCN.reference}
                              </button>
                            )}
                            {parentOfDN && (
                              <button
                                type="button"
                                onClick={() => viewInvoice(parentOfDN)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 text-gray-700 hover:bg-gray-100 dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600"
                                title="Voir la facture corrigée"
                              >
                                Corrige {parentOfDN.reference}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <TypeBadge type={inv.type} />
                    </td>
                    <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{inv.partnerName}</td>
                    <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{inv.date}</td>
                    <td className="px-6 py-4"><StatusBadge status={inv.status} /></td>
                    <td className={`px-6 py-4 text-right font-medium ${inv.type === 'CREDIT_NOTE' ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>{formatCurrency(inv.total, inv.currency)}</td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button 
                            onClick={() => viewInvoice(inv)}
                            className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 dark:hover:text-primary-400 transition-colors rounded"
                            title="View Details"
                        >
                            <Eye size={18} />
                        </button>
                        
                        {/* EDIT ACTION - Only if DRAFT */}
                        {inv.status === WorkflowStatus.DRAFT && (
                            <button 
                                onClick={() => handleEditInvoice(inv)}
                                className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 dark:hover:text-indigo-400 transition-colors rounded"
                                title="Edit Draft"
                            >
                                <Edit size={18} />
                            </button>
                        )}
                        
                        <button 
                            onClick={() => handleDownloadInvoice(inv)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 dark:hover:text-blue-400 transition-colors rounded"
                            title="Download PDF"
                        >
                            <Download size={18} />
                        </button>
                        {/* Emit Debit Note — appears on invoices cancelled by credit note */}
                        {canCreateDebitNote && (
                          <button
                            onClick={() => openDebitNoteDialog(inv)}
                            className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 dark:hover:text-emerald-400 transition-colors rounded"
                            title="Émettre une note de débit corrective"
                          >
                            <FileText size={18} />
                          </button>
                        )}
                        <button 
                            onClick={() => handleDeleteInvoice(inv.id)}
                            disabled={inv.status === WorkflowStatus.CANCELLED}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 dark:hover:text-red-400 transition-colors rounded disabled:opacity-30 disabled:cursor-not-allowed"
                            title={
                              inv.status === WorkflowStatus.DRAFT ? 'Supprimer le brouillon' :
                              inv.status === WorkflowStatus.CANCELLED ? 'Déjà annulée' :
                              (inv.status === WorkflowStatus.PAID || inv.dgiStatus === 'NORMALIZED' || !!inv.dgiReference)
                                ? 'Émettre un avoir (note de crédit)'
                                : 'Annuler la facture'
                            }
                        >
                            <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {filteredList.length === 0 && (
                     <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                            No {activeTab === 'SALES' ? 'invoices' : 'orders'} found in this view.
                        </td>
                    </tr>
                )}
              </tbody>
            </table>
            ) : (
              /* Normalized Invoices Table */
              <div className="space-y-4">
                {/* Example Section - DGI Invoice Preview */}
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-6 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center">
                      <FileText size={24} className="text-white" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-blue-900 dark:text-blue-100 mb-2">
                        📋 Exemple de Facture Normalisée DGI
                      </h3>
                      <p className="text-sm text-blue-800 dark:text-blue-200 mb-4">
                        Téléchargez cet exemple pour voir à quoi ressemble une facture normalisée avec tous les éléments DGI (QR Code, Signature Électronique, MeF, NIM, etc.)
                      </p>
                      <div className="bg-white dark:bg-gray-800 rounded-lg p-4 border border-blue-200 dark:border-blue-700">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <div className="font-semibold text-gray-900 dark:text-white">Facture N° INV-2024-001-EXEMPLE</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs font-medium">
                                <CheckCircle size={12} /> Normalisée avec succès
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              // Create example normalized invoice PDF
                              const exampleInvoice = {
                                reference: 'INV-2024-001-EXEMPLE',
                                date: '2024-12-08',
                                partnerName: 'Entreprise Exemple SARL',
                                partnerAddress: '123 Avenue de la République, Tunis 1001',
                                partnerTaxId: 'MF-123456',
                                items: [
                                  { description: 'Produit Exemple A', quantity: 10, unitPrice: 50, total: 500, taxRate: 19 },
                                  { description: 'Service Exemple B', quantity: 5, unitPrice: 100, total: 500, taxRate: 19 }
                                ],
                                subtotal: 1000,
                                taxAmount: 190,
                                total: 1190,
                                currency: 'TND' as Currency
                              };
                              const exampleNormalizedData = {
                                mef: 'MEF123456789',
                                nim: 'NIM987654321',
                                qrCode: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                                signature: 'SIGNATURE_ELECTRONIQUE_DGI_EXEMPLE',
                                normalizedAt: new Date().toISOString()
                              };
                              
                              // Generate and download
                              alert('📄 Génération du PDF exemple avec éléments DGI...\n\n✓ QR Code DGI\n✓ Signature électronique\n✓ MeF: MEF123456789\n✓ NIM: NIM987654321\n\n(Dans une vraie implémentation, un PDF serait téléchargé ici)');
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
                          >
                            <Download size={16} />
                            Télécharger l'exemple PDF
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="bg-gray-50 dark:bg-gray-700/50 rounded p-2">
                            <div className="text-gray-500 dark:text-gray-400 mb-1">MeF (Matricule Fiscal)</div>
                            <div className="font-mono font-semibold text-gray-900 dark:text-white">MEF123456789</div>
                          </div>
                          <div className="bg-gray-50 dark:bg-gray-700/50 rounded p-2">
                            <div className="text-gray-500 dark:text-gray-400 mb-1">NIM (Identifiant)</div>
                            <div className="font-mono font-semibold text-gray-900 dark:text-white">NIM987654321</div>
                          </div>
                          <div className="bg-gray-50 dark:bg-gray-700/50 rounded p-2">
                            <div className="text-gray-500 dark:text-gray-400 mb-1">QR Code DGI</div>
                            <div className="font-semibold text-green-600 dark:text-green-400">✓ Généré</div>
                          </div>
                          <div className="bg-gray-50 dark:bg-gray-700/50 rounded p-2">
                            <div className="text-gray-500 dark:text-gray-400 mb-1">Signature Électronique</div>
                            <div className="font-semibold text-green-600 dark:text-green-400">✓ Valide</div>
                          </div>
                        </div>
                        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-600">
                          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                            <AlertCircle size={14} />
                            <span>Cet exemple montre tous les éléments imprimés sur une facture normalisée DGI</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {!tenantDgiConfig ? (
                  <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-6 text-center">
                    <AlertCircle size={48} className="mx-auto mb-4 text-yellow-600 dark:text-yellow-500" />
                    <h3 className="text-lg font-semibold text-yellow-900 dark:text-yellow-100 mb-2">
                      DGI Configuration Required
                    </h3>
                    <p className="text-yellow-700 dark:text-yellow-300 mb-4">
                      You must configure your DGI API in the "API Keys" module before normalizing your invoices.
                    </p>
                    <button
                      onClick={() => {
                        // Redirect to API Keys and trigger DGI credential creation
                        window.location.hash = '#/tenant/api-keys?service=dgi_rdc&action=create';
                      }}
                      className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg font-medium"
                    >
                      Configure DGI
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-xs uppercase font-semibold tracking-wider border-b border-gray-100 dark:border-gray-700">
                        <th className="px-6 py-4">Invoice Reference</th>
                        <th className="px-6 py-4">Client</th>
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Amount</th>
                        <th className="px-6 py-4">Normalization Status</th>
                        <th className="px-6 py-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                      {tenantInvoices
                        .filter(inv => {
                          // Show VALIDATED invoices (approved and ready for normalization) - not DRAFT, not PENDING, not CANCELLED
                          // Also exclude ORDERS (they are not invoices to be normalized with DGI)
                          // IMPORTANT: Also show invoices that have been normalized (even if status changed to PAID)
                          const isValidated = inv.status === WorkflowStatus.VALIDATED;
                          const isNotOrder = inv.type !== 'ORDER';
                          const hasBeenNormalized = tenantNormalizedInvoices.some(n => n.invoiceId === inv.id);
                          
                          // Base filter: must be validated or normalized, and not an order
                          if (!((isValidated || hasBeenNormalized) && isNotOrder)) {
                            return false;
                          }
                          
                          // Apply normalization status filter
                          if (normalizationFilter !== 'ALL') {
                            const normalizedData = tenantNormalizedInvoices.find(n => n.invoiceId === inv.id);
                            const isNormalized = normalizedData?.status === 'NORMALIZED';
                            
                            if (normalizationFilter === 'PENDING' && isNormalized) {
                              return false; // Hide normalized invoices when showing only pending
                            }
                            if (normalizationFilter === 'NORMALIZED' && !isNormalized) {
                              return false; // Hide non-normalized invoices when showing only normalized
                            }
                          }
                          
                          return true;
                        })
                        .map((inv) => {
                          const normalizedData = tenantNormalizedInvoices.find(n => n.invoiceId === inv.id);
                          const isNormalized = normalizedData?.status === 'NORMALIZED';
                          const isNormalizing = normalizedData?.status === 'NORMALIZING';
                          const hasFailed = normalizedData?.status === 'NORMALIZATION_FAILED' || normalizedData?.status === 'NORMALIZATION_ERROR';
                          
                          return (
                            <tr key={inv.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                              <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{inv.reference}</td>
                              <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{inv.partnerName}</td>
                              <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{inv.date}</td>
                              <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{formatCurrency(inv.total, inv.currency)}</td>
                              <td className="px-6 py-4">
                                {isNormalized && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 border border-green-200">
                                    <CheckCircle size={14} /> Normalisée
                                  </span>
                                )}
                                {isNormalizing && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-200">
                                    <Clock size={14} /> En cours...
                                  </span>
                                )}
                                {hasFailed && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 border border-red-200">
                                    <XCircle size={14} /> Échec
                                  </span>
                                )}
                                {!normalizedData && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                                    <AlertCircle size={14} /> Non normalisée
                                  </span>
                                )}
                              </td>
                              <td className="px-6 py-4 text-center">
                                <div className="flex items-center justify-center gap-2">
                                  {!isNormalized && !isNormalizing && (
                                    <button
                                      onClick={() => handleNormalizeInvoice(inv.id)}
                                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium transition-colors"
                                      disabled={isNormalizing}
                                    >
                                      Normaliser
                                    </button>
                                  )}
                                  {isNormalized && normalizedData && (
                                    <>
                                      <button
                                        onClick={() => viewInvoice(inv)}
                                        className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 dark:hover:text-primary-400 transition-colors rounded"
                                        title="Voir les détails"
                                      >
                                        <Eye size={18} />
                                      </button>
                                      <button
                                        onClick={() => handleDownloadNormalizedInvoice(inv, normalizedData)}
                                        className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 dark:hover:text-blue-400 transition-colors rounded"
                                        title="Télécharger avec signature DGI"
                                      >
                                        <Download size={18} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      {tenantInvoices.filter(inv => {
                        const hasBeenNormalized = tenantNormalizedInvoices.some(n => n.invoiceId === inv.id);
                        return ((inv.status === WorkflowStatus.VALIDATED || hasBeenNormalized) && inv.type !== 'ORDER');
                      }).length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-6 py-12">
                            <div className="text-center max-w-2xl mx-auto">
                              <AlertCircle size={48} className="mx-auto mb-4 text-gray-400" />
                              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                                No invoices available for normalization
                              </h3>
                              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                                Invoices with status <span className="px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded font-medium">VALIDATED</span> or already normalized appear here.
                              </p>
                              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 text-left">
                                <p className="text-sm text-blue-900 dark:text-blue-100 font-medium mb-2">
                                  💡 For an invoice to appear here:
                                </p>
                                <ol className="text-sm text-blue-800 dark:text-blue-200 space-y-1 ml-4 list-decimal">
                                  <li>Create or select an invoice with status <strong>PENDING_APPROVAL</strong></li>
                                  <li>Open the invoice details</li>
                                  <li>Click the green <strong>"Validate & Deduct Stock"</strong> button</li>
                                  <li>The invoice will appear in this tab for DGI normalization</li>
                                </ol>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* 2. VIEW DETAILS (PDF-accurate preview) */}
      {view === 'VIEW' && selectedInvoice && (() => {
        const previewPartner = tenantPartners.find(p => p.id === selectedInvoice.partnerId);
        const primary = docSettings.primaryColor || '#4F46E5';
        const isOrder = selectedInvoice.type === 'ORDER';
        const documentTitle = isOrder ? 'PURCHASE ORDER'
          : (selectedInvoice.type as any) === 'QUOTE' ? 'QUOTE'
          : (selectedInvoice.type as any) === 'PROFORMA' ? 'PROFORMA'
          : 'INVOICE';
        const refLabel = isOrder ? 'PO#'
          : (selectedInvoice.type as any) === 'QUOTE' ? 'Quote#'
          : (selectedInvoice.type as any) === 'PROFORMA' ? 'Proforma#'
          : 'Invoice#';
        const toLabel = isOrder ? 'Order From:' : 'Invoice To:';
        const taxRatePct = selectedInvoice.subtotal > 0
          ? ((selectedInvoice.taxAmount / Math.max(1, (selectedInvoice.subtotal - (selectedInvoice.discountAmount || 0)))) * 100).toFixed(2)
          : '0.00';
        const discountAmount = Number(selectedInvoice.discountAmount || 0);
        const discountType = selectedInvoice.discountType;
        const discountValue = Number(selectedInvoice.discountValue || 0);
        const discountLabel = discountType === 'PERCENT'
          ? `Discount (${discountValue}%):`
          : 'Discount:';
        const totalInWordsFR = numberToWords(selectedInvoice.total || 0, selectedInvoice.currency, 'fr');
        const totalInWordsEN = numberToWords(selectedInvoice.total || 0, selectedInvoice.currency, 'en');
        const paymentLabels: Record<string, string> = {
          CASH: 'Cash', BANK_TRANSFER: 'Bank Transfer', MOBILE_MONEY: 'Mobile Money',
          CARD: 'Card', CHEQUE: 'Cheque', CHECK: 'Check'
        };
        const paymentLabel = selectedInvoice.paymentMethod
          ? (paymentLabels[selectedInvoice.paymentMethod as string] || String(selectedInvoice.paymentMethod).replace('_', ' '))
          : '';
        const termsText = selectedInvoice.notes || docSettings.footerNotes || 'Thank you for your business. Payment terms and conditions apply as per agreement.';
        const isDraft = selectedInvoice.status === WorkflowStatus.DRAFT;
        const normalized = (selectedInvoice as any).normalizedData;

        return (
        <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in zoom-in duration-200">
            {/* Top toolbar (not printed / not part of PDF look) */}
            <div className="flex items-center justify-between print:hidden">
              <button onClick={() => setView('LIST')} className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <ArrowLeft size={16} /> Back to list
              </button>
              <div className="flex items-center gap-2">
                {!isOrder && (
                  <button
                    onClick={() => setPreviewCopyLabel(l => l === 'ORIGINAL' ? 'DUPLICATA' : 'ORIGINAL')}
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                    title="Toggle between Original and Duplicate"
                  >
                    {previewCopyLabel === 'ORIGINAL' ? 'Mark as Duplicate' : 'Mark as Original'}
                  </button>
                )}
                <button
                  onClick={() => handleDownloadInvoice(selectedInvoice)}
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                >
                  <Download size={14} /> Download PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium bg-gray-700 hover:bg-gray-800 text-white rounded-lg transition-colors"
                >
                  <Printer size={14} /> Print
                </button>
              </div>
            </div>

            {/* PDF-accurate sheet — A4 proportions (210 x 297 mm) */}
            <div
              className="relative bg-white text-gray-900 shadow-2xl mx-auto print:shadow-none print:m-0"
              style={{
                width: '210mm',
                minHeight: '297mm',
                maxWidth: '100%',
                padding: '20mm',
                fontFamily: 'Helvetica, Arial, sans-serif',
                fontSize: '9pt',
                lineHeight: 1.4,
                boxSizing: 'border-box',
              }}
            >
              {/* DRAFT watermark */}
              {isDraft && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden select-none"
                  style={{ zIndex: 1 }}
                >
                  <div
                    className="absolute inset-0 flex items-center justify-center"
                    style={{
                      transform: 'rotate(-35deg)',
                      color: '#d1d5db',
                      opacity: 0.18,
                      fontSize: '140pt',
                      fontWeight: 900,
                      letterSpacing: '0.1em',
                    }}
                  >
                    DRAFT
                  </div>
                </div>
              )}

              <div className="relative" style={{ zIndex: 2 }}>
                {/* Top accent line */}
                <div style={{ height: '2px', background: primary, marginBottom: '6mm' }} />

                {/* ORIGINAL / DUPLICATA stamp (sales invoices only) */}
                {!isOrder && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '4mm',
                      right: 0,
                      fontSize: '9pt',
                      fontWeight: 700,
                      letterSpacing: '0.1em',
                      padding: '1mm 3mm',
                      border: `1px solid ${previewCopyLabel === 'ORIGINAL' ? primary : '#B91C1C'}`,
                      color: previewCopyLabel === 'ORIGINAL' ? primary : '#B91C1C',
                      borderRadius: '2px',
                    }}
                  >
                    {previewCopyLabel === 'ORIGINAL' ? 'ORIGINAL INVOICE' : 'DUPLICATE'}
                  </div>
                )}
                {/* HEADER : logo + company + document title */}
                <div className="flex justify-between items-start">
                  <div className="flex gap-3 items-start" style={{ minWidth: 0 }}>
                    {companySettings.logoUrl ? (
                      <img
                        src={companySettings.logoUrl}
                        alt="Logo"
                        style={{ width: '35mm', height: '35mm', objectFit: 'contain', flexShrink: 0 }}
                      />
                    ) : (
                      <div
                        className="flex items-center justify-center rounded"
                        style={{ width: '35mm', height: '35mm', background: '#F3F4F6', flexShrink: 0 }}
                      >
                        <Building size={36} style={{ color: primary }} />
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '13pt', fontWeight: 700, color: '#1E1E1E' }}>
                        {companySettings.name}
                      </div>
                      <div style={{ fontSize: '8pt', color: '#646464', whiteSpace: 'pre-line', marginTop: '1mm' }}>
                        {companySettings.address}
                      </div>
                      {companySettings.email && (
                        <div style={{ fontSize: '8pt', color: '#646464' }}>{companySettings.email}</div>
                      )}
                      {companySettings.phone && (
                        <div style={{ fontSize: '8pt', color: '#646464' }}>{companySettings.phone}</div>
                      )}
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: '28pt',
                      fontWeight: 700,
                      color: primary,
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                      alignSelf: 'flex-end',
                    }}
                  >
                    {documentTitle}
                  </div>
                </div>

                {/* INVOICE TO / DOCUMENT DETAILS */}
                <div className="grid grid-cols-2 gap-6" style={{ marginTop: '10mm' }}>
                  {/* Left: partner info */}
                  <div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: '#3C3C3C' }}>{toLabel}</div>
                    <div style={{ fontSize: '10pt', color: '#1E1E1E', marginTop: '1.5mm' }}>
                      {selectedInvoice.partnerName || 'N/A'}
                    </div>
                    {previewPartner && (
                      <div style={{ fontSize: '8pt', color: '#646464', marginTop: '1.5mm', lineHeight: 1.6 }}>
                        {previewPartner.address?.street && <div>{previewPartner.address.street}</div>}
                        {([previewPartner.address?.city, previewPartner.address?.zip].filter(Boolean).join(', ')) && (
                          <div>{[previewPartner.address?.city, previewPartner.address?.zip].filter(Boolean).join(', ')}</div>
                        )}
                        {previewPartner.address?.country && <div>{previewPartner.address.country}</div>}
                        {previewPartner.email && <div><strong>Email: </strong>{previewPartner.email}</div>}
                        {previewPartner.phone && <div><strong>Tel: </strong>{previewPartner.phone}</div>}
                        {previewPartner.taxId && <div><strong>Tax ID: </strong>{previewPartner.taxId}</div>}
                      </div>
                    )}
                  </div>

                  {/* Right: document details */}
                  <div style={{ fontSize: '9pt', color: '#3C3C3C' }}>
                    <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                      <strong>{refLabel}</strong>
                      <span>{selectedInvoice.reference}</span>
                    </div>
                    {selectedInvoice.draftReference && (
                      <div className="flex justify-between" style={{ fontSize: '8pt', fontStyle: 'italic', color: '#646464', padding: '0.5mm 0' }}>
                        <span>Draft Ref:</span>
                        <span>{selectedInvoice.draftReference}</span>
                      </div>
                    )}
                    <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                      <strong>Date:</strong>
                      <span>{selectedInvoice.date}</span>
                    </div>
                    <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                      <strong>Due Date:</strong>
                      <span>{selectedInvoice.dueDate}</span>
                    </div>
                    {selectedInvoice.externalReference && (
                      <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                        <strong>Reference:</strong>
                        <span>{selectedInvoice.externalReference}</span>
                      </div>
                    )}
                    {selectedInvoice.proformaReference && (
                      <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                        <strong>Proforma Ref:</strong>
                        <span>{selectedInvoice.proformaReference}</span>
                      </div>
                    )}
                    {paymentLabel && (
                      <div className="flex justify-between" style={{ padding: '0.5mm 0' }}>
                        <strong>Payment Method:</strong>
                        <span>{paymentLabel}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* ITEMS TABLE */}
                <table
                  style={{
                    width: '100%',
                    marginTop: '10mm',
                    borderCollapse: 'collapse',
                    fontSize: '9pt',
                  }}
                >
                  <thead>
                    <tr style={{ background: primary, color: '#FFFFFF' }}>
                      <th style={{ textAlign: 'left', padding: '2.5mm 3mm', fontWeight: 700, width: '8%' }}>SL.</th>
                      <th style={{ textAlign: 'left', padding: '2.5mm 3mm', fontWeight: 700 }}>Item Description</th>
                      <th style={{ textAlign: 'left', padding: '2.5mm 3mm', fontWeight: 700, width: '12%' }}>Unit</th>
                      <th style={{ textAlign: 'right', padding: '2.5mm 3mm', fontWeight: 700, width: '16%' }}>Price</th>
                      <th style={{ textAlign: 'right', padding: '2.5mm 3mm', fontWeight: 700, width: '10%' }}>Qty.</th>
                      <th style={{ textAlign: 'right', padding: '2.5mm 3mm', fontWeight: 700, width: '18%' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items.map((item, idx) => (
                      <tr key={item.id} style={{ borderBottom: '0.5px solid #F0F0F0' }}>
                        <td style={{ padding: '2.5mm 3mm', color: '#282828', verticalAlign: 'top' }}>{idx + 1}</td>
                        <td style={{ padding: '2.5mm 3mm', color: '#282828', verticalAlign: 'top', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          {item.productName || 'N/A'}
                        </td>
                        <td style={{ padding: '2.5mm 3mm', color: '#282828', verticalAlign: 'top' }}>{(item as any).unit || '-'}</td>
                        <td style={{ padding: '2.5mm 3mm', textAlign: 'right', color: '#282828', verticalAlign: 'top' }}>
                          {formatCurrency(item.unitPrice || 0, selectedInvoice.currency)}
                        </td>
                        <td style={{ padding: '2.5mm 3mm', textAlign: 'right', color: '#282828', verticalAlign: 'top' }}>{item.quantity || 0}</td>
                        <td style={{ padding: '2.5mm 3mm', textAlign: 'right', color: '#282828', verticalAlign: 'top' }}>
                          {formatCurrency(item.total || 0, selectedInvoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* TOTALS */}
                <div className="flex justify-end" style={{ marginTop: '6mm' }}>
                  <div style={{ width: '70mm', fontSize: '9pt', color: '#505050' }}>
                    <div className="flex justify-between" style={{ padding: '1mm 0' }}>
                      <span>Sub Total:</span>
                      <span>{formatCurrency(selectedInvoice.subtotal, selectedInvoice.currency)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <div className="flex justify-between" style={{ padding: '1mm 0', color: '#B91C1C' }}>
                        <span>{discountLabel}</span>
                        <span>- {formatCurrency(discountAmount, selectedInvoice.currency)}</span>
                      </div>
                    )}
                    {discountAmount > 0 && (
                      <div className="flex justify-between" style={{ padding: '1mm 0' }}>
                        <span>Net amount:</span>
                        <span>{formatCurrency((selectedInvoice.subtotal || 0) - discountAmount, selectedInvoice.currency)}</span>
                      </div>
                    )}
                    {selectedInvoice.type !== 'ORDER' && (
                      <>
                        <div className="flex justify-between" style={{ padding: '1mm 0' }}>
                          <span>Tax rate (VAT):</span>
                          <span>{taxRatePct}%</span>
                        </div>
                        <div className="flex justify-between" style={{ padding: '1mm 0' }}>
                          <span>Tax amount (VAT):</span>
                          <span>{formatCurrency(selectedInvoice.taxAmount || 0, selectedInvoice.currency)}</span>
                        </div>
                      </>
                    )}
                    <div
                      className="flex justify-between"
                      style={{
                        padding: '2mm 0',
                        fontSize: '11pt',
                        fontWeight: 700,
                        color: '#1E1E1E',
                        borderTop: '0.5px solid #E5E7EB',
                        marginTop: '1mm',
                      }}
                    >
                      <span>Total:</span>
                      <span>{formatCurrency(selectedInvoice.total, selectedInvoice.currency)}</span>
                    </div>
                  </div>
                </div>

                {/* TOTAL IN WORDS */}
                {!isOrder && (
                  <div
                    style={{
                      marginTop: '4mm',
                      padding: '3mm 4mm',
                      border: '0.5px solid #E5E7EB',
                      background: '#FAFAFA',
                      fontSize: '8.5pt',
                      color: '#3C3C3C',
                      lineHeight: 1.5,
                    }}
                  >
                    <strong>Amount in words: </strong>
                    <span style={{ fontStyle: 'italic' }}>{totalInWordsEN}.</span>
                  </div>
                )}

                {/* FOOTER : Payment Info + Payment Instructions */}
                <div
                  className="grid grid-cols-2 gap-8"
                  style={{ marginTop: '20mm', paddingTop: '4mm' }}
                >
                  <div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: primary, marginBottom: '2mm' }}>
                      Payment Info
                    </div>
                    {companySettings.bankReference && (
                      <div style={{ fontSize: '8pt', color: '#3C3C3C', marginBottom: '1.5mm' }}>
                        <strong>Account: </strong>
                        <span style={{ whiteSpace: 'pre-line' }}>{companySettings.bankReference}</span>
                      </div>
                    )}
                    <div style={{ fontSize: '7pt', color: '#646464', lineHeight: 1.6 }}>
                      {companySettings.rccm && <div>RCCM: {companySettings.rccm}</div>}
                      {companySettings.idNat && <div>ID Nat: {companySettings.idNat}</div>}
                      {companySettings.nif && <div>NIF: {companySettings.nif}</div>}
                      {(companySettings as any).tvaNum && <div>TVA: {(companySettings as any).tvaNum}</div>}
                      {(companySettings as any).capitalSocial && <div>Capital: {(companySettings as any).capitalSocial}</div>}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: primary, marginBottom: '2mm' }}>
                      Payment Instructions
                    </div>
                    <div style={{ fontSize: '8pt', color: '#3C3C3C', whiteSpace: 'pre-line', lineHeight: 1.6 }}>
                      {termsText}
                    </div>
                  </div>
                </div>

                {/* SIGNATURE & STAMP ZONE */}
                <div
                  className="grid grid-cols-2 gap-8"
                  style={{ marginTop: '12mm' }}
                >
                  <div>
                    <div style={{ fontSize: '8pt', color: '#646464', marginBottom: '1mm' }}>
                      {isOrder ? 'Supplier signature & stamp' : 'Client signature & stamp'}
                    </div>
                    <div style={{ height: '22mm', border: '0.5px dashed #9CA3AF', borderRadius: '2px' }} />
                  </div>
                  <div>
                    <div style={{ fontSize: '8pt', color: '#646464', marginBottom: '1mm', textAlign: 'right' }}>
                      Authorized signature & company stamp
                    </div>
                    <div style={{ height: '22mm', border: '0.5px dashed #9CA3AF', borderRadius: '2px' }} />
                  </div>
                </div>

                {/* Bottom accent line */}
                <div style={{ height: '2px', background: primary, marginTop: '8mm' }} />

                {/* Page indicator (matches addPageNumbers) */}
                <div style={{ textAlign: 'center', fontSize: '8pt', color: '#787878', marginTop: '2mm' }}>
                  Page 1/{normalized ? 2 : 1}
                </div>
              </div>
            </div>

            {/* Optional DGI Annex page preview (matches drawDGIAnnexPage) */}
            {normalized && (
              <div
                className="relative bg-white text-gray-900 shadow-2xl mx-auto print:shadow-none print:m-0"
                style={{
                  width: '210mm',
                  minHeight: '297mm',
                  maxWidth: '100%',
                  padding: '20mm',
                  fontFamily: 'Helvetica, Arial, sans-serif',
                  fontSize: '9pt',
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ height: '2px', background: primary, marginBottom: '6mm' }} />
                <div className="flex gap-3 items-start" style={{ marginBottom: '6mm' }}>
                  {companySettings.logoUrl && (
                    <img src={companySettings.logoUrl} alt="Logo" style={{ width: '22mm', height: '22mm', objectFit: 'contain' }} />
                  )}
                  <div>
                    <div style={{ fontSize: '12pt', fontWeight: 700 }}>{companySettings.name}</div>
                    <div style={{ fontSize: '8pt', color: '#646464', whiteSpace: 'pre-line' }}>{companySettings.address}</div>
                  </div>
                </div>

                <div style={{ background: primary, color: '#fff', padding: '3mm 4mm', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '14pt', fontWeight: 700 }}>ANNEXE - CERTIFICATION DGI</div>
                  <div style={{ fontSize: '9pt' }}>Feuille jointe à la facture</div>
                </div>

                <div style={{ marginTop: '4mm', background: '#F9FAFB', border: '0.5px solid #E5E7EB', padding: '3mm 4mm' }}>
                  <div style={{ fontSize: '8pt', fontWeight: 700, color: '#4B5563' }}>FACTURE DE RÉFÉRENCE</div>
                  <div style={{ fontSize: '11pt', fontWeight: 700, color: '#111827', marginTop: '1mm' }}>{selectedInvoice.reference}</div>
                  <div className="flex justify-between" style={{ fontSize: '8pt', color: '#646464', marginTop: '1mm' }}>
                    <span>Client: {selectedInvoice.partnerName}</span>
                    <span>Montant TTC: {formatCurrency(selectedInvoice.total || 0, selectedInvoice.currency)}</span>
                  </div>
                </div>

                <div style={{ marginTop: '4mm', background: '#DCFCE7', padding: '2.5mm 4mm', display: 'flex', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: '11pt', fontWeight: 700, color: '#166534' }}>FACTURE NORMALISÉE DGI</div>
                  <div style={{ fontSize: '8pt', color: '#166534' }}>
                    {normalized.normalizedAt ? `Normalisée le ${new Date(normalized.normalizedAt).toLocaleString('fr-FR')}` : ''}
                  </div>
                </div>

                <div style={{ marginTop: '2mm', background: '#F9FAFB', border: '0.5px solid #E5E7EB', padding: '4mm', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
                  <div>
                    <div style={{ fontSize: '7pt', fontWeight: 700, color: '#4B5563' }}>MATRICULE FISCAL (MeF)</div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: '#111827', marginTop: '1mm' }}>
                      {normalized.dgiSignature?.certificateNumber || 'N/A'}
                    </div>
                    <div style={{ fontSize: '7pt', fontWeight: 700, color: '#4B5563', marginTop: '4mm' }}>NUMÉRO D'IDENTIFICATION (NIM)</div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: '#111827', marginTop: '1mm' }}>{normalized.nim || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '7pt', fontWeight: 700, color: '#4B5563' }}>CODE DGI UNIQUE</div>
                    <div style={{ fontSize: '9pt', fontWeight: 700, color: '#111827', marginTop: '1mm' }}>
                      {normalized.dgiReference || normalized.dgiSignature?.signatureReference || 'N/A'}
                    </div>
                    <div style={{ width: '20mm', height: '20mm', border: '0.5px solid #9CA3AF', marginTop: '3mm', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '6pt', color: '#6B7280' }}>
                      QR CODE<br/>DGI
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '4mm' }}>
                  <div style={{ fontSize: '7pt', fontWeight: 700, color: '#4B5563' }}>SIGNATURE ÉLECTRONIQUE DGI</div>
                  <div style={{ fontSize: '6pt', color: '#4B5563', wordBreak: 'break-all', marginTop: '1mm' }}>
                    {normalized.dgiSignature?.signatureValue || 'N/A'}
                  </div>
                  <div style={{ fontSize: '6pt', fontStyle: 'italic', color: '#6B7280', marginTop: '2mm' }}>
                    Cette facture a été normalisée et certifiée par la Direction Générale des Impôts (DGI).
                  </div>
                  {normalized.dgiQRCode?.verificationUrl && (
                    <div style={{ fontSize: '6pt', color: primary, marginTop: '1mm' }}>
                      Vérification en ligne: {normalized.dgiQRCode.verificationUrl}
                    </div>
                  )}
                </div>

                <div style={{ height: '2px', background: primary, marginTop: '10mm' }} />
                <div style={{ textAlign: 'center', fontSize: '8pt', color: '#787878', marginTop: '2mm' }}>Page 2/2</div>
              </div>
            )}

            {/* Workflow actions — outside the "PDF sheet" */}
            <div className="print:hidden bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4 flex justify-end items-center gap-2">
              {selectedInvoice.status === WorkflowStatus.DRAFT && (
                <button 
                  onClick={() => handleStatusUpdate(WorkflowStatus.PENDING_APPROVAL)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-md text-sm transition-colors"
                >
                  Submit for Approval
                </button>
              )}
              {selectedInvoice.status === WorkflowStatus.PENDING_APPROVAL && canUserApproveInvoice(selectedInvoice) && (
                <>
                  <button 
                    onClick={handleApproveInvoice}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-md text-sm transition-colors flex items-center gap-1.5"
                  >
                    <CheckCircle size={14} /> Approve Invoice
                  </button>
                  <button 
                    onClick={() => { setRejectionNote(''); setShowRejectionModal(true); }}
                    className="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-md text-sm transition-colors flex items-center gap-1.5"
                  >
                    <X size={14} /> Reject Document
                  </button>
                </>
              )}
              {selectedInvoice.status === WorkflowStatus.PENDING_APPROVAL && !canUserApproveInvoice(selectedInvoice) && (
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md px-3 py-2 text-sm text-yellow-800 dark:text-yellow-200 flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>⏳ En attente d'approbation par un autre utilisateur</span>
                </div>
              )}
              <button 
                onClick={() => setShowHistory(!showHistory)}
                className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1.5 rounded-md text-sm transition-colors flex items-center gap-1.5"
              >
                <History size={14} /> {showHistory ? 'Hide' : 'View'} History
              </button>
            </div>

            {/* HISTORY PANEL */}
            {showHistory && (
                    <div className="print:hidden bg-gray-50 dark:bg-gray-900/50 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
                        <div className="flex items-center gap-2 mb-4">
                            <Clock size={20} className="text-gray-600 dark:text-gray-400" />
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Document History & Audit Trail</h3>
                        </div>
                        
                        {/* Created By Info */}
                        {selectedInvoice.createdBy && (
                            <div className="mb-4 pb-4 border-b border-gray-200 dark:border-gray-700">
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center flex-shrink-0">
                                        <UserCheck size={16} className="text-primary-600" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                                            Created by <span className="text-primary-600">{selectedInvoice.createdBy}</span>
                                        </p>
                                        <p className="text-xs text-gray-500 mt-0.5">
                                            {selectedInvoice.createdAt ? new Date(selectedInvoice.createdAt).toLocaleString() : 'N/A'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        {/* Approval Workflow History */}
                        {selectedInvoice.approvalHistory && selectedInvoice.approvalHistory.length > 0 && (
                            <div className="mb-4 pb-4 border-b border-gray-200 dark:border-gray-700">
                                <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                                    <CheckCircle size={16} className="text-green-600" />
                                    Workflow History
                                </h4>
                                <div className="space-y-2">
                                    {selectedInvoice.approvalHistory.map((approval: any, index: number) => {
                                        // Detect rejection
                                        const isRejection = approval.approvedBy && approval.approvedBy.startsWith('REJECTED:');
                                        const rejectionComment = isRejection 
                                          ? approval.approvedBy.replace(/^REJECTED: /, '').replace(/ \(by .+\)$/, '')
                                          : null;
                                        const rejectedBy = isRejection && approval.approvedBy.match(/\(by (.+)\)$/)
                                          ? approval.approvedBy.match(/\(by (.+)\)$/)[1]
                                          : approval.approvedBy;
                                        
                                        return (
                                          <div 
                                            key={index} 
                                            className={`flex items-start gap-3 rounded-lg p-3 ${
                                              isRejection 
                                                ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800' 
                                                : 'bg-green-50 dark:bg-green-900/20'
                                            }`}
                                          >
                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                                              isRejection
                                                ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400'
                                                : 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400'
                                            }`}>
                                              {approval.level}
                                            </div>
                                            <div className="flex-1">
                                              {isRejection ? (
                                                <>
                                                  <p className="text-sm font-medium text-red-900 dark:text-red-100">
                                                    Level {approval.level} rejected by <span className="text-red-600 dark:text-red-400">{rejectedBy}</span>
                                                  </p>
                                                  <p className="text-sm text-red-700 dark:text-red-300 mt-1 italic">
                                                    "{rejectionComment}"
                                                  </p>
                                                </>
                                              ) : (
                                                <p className="text-sm font-medium text-gray-900 dark:text-white">
                                                  Level {approval.level} approved by <span className="text-green-600">{approval.approvedBy}</span>
                                                </p>
                                              )}
                                              <p className="text-xs text-gray-500 mt-0.5">
                                                {new Date(approval.approvedAt).toLocaleString()}
                                              </p>
                                            </div>
                                          </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        
                        {/* History Timeline */}
                        {selectedInvoice.history && selectedInvoice.history.length > 0 ? (
                            <div className="space-y-4">
                                {[...selectedInvoice.history].reverse().map((entry, index) => {
                                    const actionColors: Record<InvoiceHistoryEntry['action'], string> = {
                                        CREATED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
                                        EDITED: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
                                        SUBMITTED: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
                                        APPROVED: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
                                        REJECTED: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
                                        VALIDATED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
                                        PAID: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400',
                                        CANCELLED: 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400'
                                    };
                                    
                                    return (
                                        <div key={entry.id} className="flex items-start gap-3 relative">
                                            {index < selectedInvoice.history!.length - 1 && (
                                                <div className="absolute left-4 top-8 bottom-0 w-0.5 bg-gray-200 dark:bg-gray-700"></div>
                                            )}
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs ${actionColors[entry.action]}`}>
                                                {entry.action[0]}
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <p className="font-medium text-gray-900 dark:text-white">
                                                            {entry.action.replace('_', ' ')}
                                                        </p>
                                                        <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                                                            by <span className="font-medium">{entry.userName}</span>
                                                            {entry.userRole && <span className="text-gray-500"> ({entry.userRole})</span>}
                                                        </p>
                                                        {entry.details && (
                                                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                                                {entry.details}
                                                            </p>
                                                        )}
                                                        {entry.changes && Object.keys(entry.changes).length > 0 && (
                                                            <div className="mt-2 text-xs bg-white dark:bg-gray-800 rounded p-2 border border-gray-200 dark:border-gray-700">
                                                                <span className="font-medium text-gray-700 dark:text-gray-300">Changes:</span>
                                                                {Object.entries(entry.changes).map(([field, change]: [string, any]) => (
                                                                    <div key={field} className="mt-1 text-gray-600 dark:text-gray-400">
                                                                        <span className="font-medium">{field}:</span>{' '}
                                                                        <span className="line-through text-red-600">{String(change.from)}</span>{' '}
                                                                        → <span className="text-green-600">{String(change.to)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-gray-500 whitespace-nowrap">
                                                        {new Date(entry.timestamp).toLocaleString('en-US', { 
                                                            month: 'short', 
                                                            day: 'numeric', 
                                                            hour: '2-digit', 
                                                            minute: '2-digit' 
                                                        })}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">
                                No history entries yet. Actions will be tracked here.
                            </p>
                        )}
                    </div>
                )}
        </div>
        );
      })()}

      {/* 3. CREATE / EDIT FORM */}
      {view === 'CREATE' && (() => {
        const isOrder = formData.type === 'ORDER';
        const accent = isOrder
          ? { from: 'from-orange-500', via: 'via-amber-500', to: 'to-rose-500', text: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/20', ring: 'focus:ring-orange-500', btn: 'bg-orange-600 hover:bg-orange-700', badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-800' }
          : { from: 'from-primary-500', via: 'via-purple-500', to: 'to-pink-500', text: 'text-primary-600 dark:text-primary-400', bg: 'bg-primary-50 dark:bg-primary-900/20', ring: 'focus:ring-primary-500', btn: 'bg-primary-600 hover:bg-primary-700', badge: 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300', border: 'border-primary-200 dark:border-primary-800' };
        const itemCount = formData.items?.length || 0;
        const selectedPartner = tenantPartners.find(p => p.id === formData.partnerId);
        return (
      <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300 pb-10">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <button onClick={() => setView('LIST')} className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors">
            <ArrowLeft size={16} /> Back to list
          </button>
          <div className="text-xs text-gray-500 dark:text-gray-400 hidden sm:flex items-center gap-1.5">
            <span>Invoices</span>
            <ChevronRight size={14} />
            <span className="font-medium text-gray-700 dark:text-gray-200">{formData.id ? 'Edit' : 'New'} {isOrder ? 'Purchase Order' : 'Invoice'}</span>
          </div>
        </div>

        {/* Hero header */}
        <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${accent.from} ${accent.via} ${accent.to} text-white shadow-xl`}>
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none"></div>
          <div className="relative p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shadow-inner">
                {isOrder ? <ShoppingCart size={28} /> : <Receipt size={28} />}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-white/20 backdrop-blur">
                    {isOrder ? 'Purchase Order' : 'Invoice'}
                  </span>
                  {formData.reference && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-black/20">
                      {formData.reference}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold">
                  {formData.id ? 'Edit' : 'New'} {isOrder ? 'Purchase Order' : 'Invoice'}
                </h1>
                <p className="text-white/80 text-sm mt-1">
                  {formData.id ? 'Update document details, items and totals' : 'Fill in the details below to create a new document'}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="text-xs uppercase tracking-wider text-white/70">Total</div>
              <div className="text-3xl font-bold tabular-nums">{formatCurrency(formData.total || 0, formData.currency)}</div>
              <div><StatusBadge status={formData.status || WorkflowStatus.DRAFT} /></div>
            </div>
          </div>
        </div>

        {/* Step 1 — Partner & dates */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <header className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
            <div className={`w-8 h-8 rounded-lg ${accent.bg} ${accent.text} flex items-center justify-center text-sm font-bold`}>1</div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">General information</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">Partner, dates and currency</p>
            </div>
          </header>
          <div className="p-6 grid grid-cols-1 md:grid-cols-6 gap-5">
            <div className="md:col-span-3">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                {isOrder ? <Building size={13}/> : <Users size={13}/>}
                {isOrder ? 'Supplier' : 'Client'}
              </label>
              <div className="relative">
                <select 
                  className={`w-full appearance-none border border-gray-300 dark:border-gray-600 rounded-lg pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 ${accent.ring} outline-none transition-all`}
                  onChange={(e) => {
                      const p = tenantPartners.find(x => x.id === e.target.value);
                      if (p) setFormData({ ...formData, partnerId: p.id, partnerName: p.name });
                  }}
                  value={formData.partnerId || ''}
                >
                  <option value="">-- Choose {isOrder ? 'supplier' : 'client'} --</option>
                  {tenantPartners
                      .filter(p => isOrder ? p.type === PartnerType.SUPPLIER : p.type === PartnerType.CLIENT)
                      .map(p => <option key={p.id} value={p.id}>{p.name}</option>)
                  }
                </select>
                <div className={`absolute left-3 top-1/2 -translate-y-1/2 ${accent.text}`}>
                  {isOrder ? <Building size={16}/> : <User size={16}/>}
                </div>
              </div>
              {selectedPartner && (
                <div className="mt-2 text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <CheckCircle size={12} className="text-emerald-500"/>
                  <span>Selected: <span className="font-medium text-gray-700 dark:text-gray-200">{selectedPartner.name}</span></span>
                </div>
              )}
            </div>

            <div className="md:col-span-1">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                <Calendar size={13}/> Issued
              </label>
              <input 
                type="date" 
                className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 ${accent.ring} outline-none`}
                value={formData.date}
                onChange={(e) => setFormData({...formData, date: e.target.value})}
              />
            </div>

            <div className="md:col-span-1">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                <Clock size={13}/> Due
              </label>
              <input 
                type="date" 
                className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 ${accent.ring} outline-none`}
                value={formData.dueDate}
                onChange={(e) => setFormData({...formData, dueDate: e.target.value})}
              />
            </div>

            <div className="md:col-span-1">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                <CreditCard size={13}/> Currency
              </label>
              <select 
                className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 ${accent.ring} outline-none`}
                value={formData.currency}
                onChange={(e) => setFormData({...formData, currency: e.target.value as Currency})}
              >
                <option value="USD">USD ($)</option>
                <option value="CDF">CDF (FC)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <div className="md:col-span-6">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                <Hash size={13}/> Document Reference
              </label>
              <input 
                type="text" 
                value={formData.reference}
                onChange={(e) => setFormData({...formData, reference: e.target.value})}
                className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 font-mono text-gray-900 dark:text-white focus:ring-2 ${accent.ring} outline-none`}
                placeholder="Auto-generated..."
              />
            </div>
          </div>
        </section>

        {/* Step 2 — Line items */}
        <section className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <header className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-lg ${accent.bg} ${accent.text} flex items-center justify-center text-sm font-bold`}>2</div>
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">Line items</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">Products or services included in this document</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${accent.badge}`}>
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="bg-gray-50 dark:bg-gray-700/40">
                <tr className="text-left text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                  <th className="p-3 pl-6">Product / Service</th>
                  <th className="p-3 w-20 text-center">Qty</th>
                  <th className="p-3 w-28 text-center">Unit</th>
                  <th className="p-3 w-32 text-right">Unit Price</th>
                  <th className="p-3 w-32 text-right">Total</th>
                  <th className="p-3 w-12 pr-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {itemCount === 0 && (
                  <tr>
                    <td colSpan={6} className="p-10 text-center">
                      <div className="flex flex-col items-center gap-3 text-gray-400 dark:text-gray-500">
                        <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                          <Package size={24} />
                        </div>
                        <div>
                          <p className="font-medium text-gray-600 dark:text-gray-300">No items yet</p>
                          <p className="text-xs">Add products from stock or create custom items below</p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                {formData.items?.map((item, idx) => (
                  <tr key={item.id} className="group hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td className="p-3 pl-6 dark:text-white align-top" style={{ maxWidth: '320px' }}>
                      <div className="flex items-start gap-2">
                        <span className="mt-2 text-[10px] font-mono text-gray-400 bg-gray-100 dark:bg-gray-700 rounded px-1.5 py-0.5 min-w-[22px] text-center">{idx + 1}</span>
                        <textarea
                          rows={1}
                          className="flex-1 bg-transparent border border-transparent hover:border-gray-200 dark:hover:border-gray-600 focus:border-primary-500 focus:bg-white dark:focus:bg-gray-900 rounded px-2 py-1.5 outline-none dark:text-white placeholder-gray-400 resize-y whitespace-normal break-words transition-all"
                          placeholder="Item description"
                          value={item.productName}
                          onChange={(e) => updateItem(item.id, 'productName', e.target.value)}
                        />
                      </div>
                    </td>
                    <td className="p-3 align-top">
                      <input 
                        type="number" 
                        className={`w-full border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1.5 bg-white dark:bg-gray-900 dark:text-white text-center focus:ring-2 ${accent.ring} outline-none`}
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, 'quantity', parseInt(e.target.value) || 0)}
                        min="1"
                      />
                    </td>
                    <td className="p-3 align-top">
                      <select
                        className={`w-full border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1.5 bg-white dark:bg-gray-900 dark:text-white text-center focus:ring-2 ${accent.ring} outline-none`}
                        value={item.unit || 'pcs'}
                        onChange={(e) => updateItem(item.id, 'unit' as keyof InvoiceItem, e.target.value)}
                      >
                        {INVOICE_UNITS.includes(item.unit || 'pcs') ? null : (
                          <option value={item.unit}>{item.unit}</option>
                        )}
                        {INVOICE_UNITS.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3 text-right align-top">
                      <input 
                        type="number" 
                        className={`w-full text-right border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1.5 bg-white dark:bg-gray-900 dark:text-white tabular-nums focus:ring-2 ${accent.ring} outline-none`}
                        value={item.unitPrice}
                        onChange={(e) => updateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                      />
                    </td>
                    <td className="p-3 text-right font-semibold dark:text-white tabular-nums align-top">
                      {formatCurrency(item.total, formData.currency)}
                    </td>
                    <td className="p-3 pr-4 text-center align-top">
                      <button 
                        onClick={() => removeItem(item.id)} 
                        className="opacity-60 group-hover:opacity-100 text-red-500 hover:text-white hover:bg-red-500 rounded-md p-1.5 transition-all"
                        title="Remove item"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Add Item Row */}
          <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/20 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
              <select 
                className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-9 pr-3 py-2.5 bg-white dark:bg-gray-900 dark:text-white text-sm font-medium focus:ring-2 ${accent.ring} outline-none`}
                onChange={(e) => {
                    if (e.target.value) {
                        addItemFromStock(e.target.value);
                        e.target.value = "";
                    }
                }}
              >
                <option value="">+ Add product from Stock...</option>
                {tenantProducts.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stock: {p.stockLevel}) - {formatCurrency(isOrder ? p.priceDetails.cost : p.priceDetails.selling, formData.currency)}
                  </option>
                ))}
              </select>
            </div>
            <button 
              onClick={addCustomItem}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed ${accent.border} ${accent.text} hover:${accent.bg} font-medium text-sm transition-colors`}
            >
              <PenTool size={14} /> Add custom item
            </button>
          </div>
        </section>

        {/* Step 3 — Payment, notes & totals */}
        <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
            <header className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/30">
              <div className={`w-8 h-8 rounded-lg ${accent.bg} ${accent.text} flex items-center justify-center text-sm font-bold`}>3</div>
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">Payment & notes</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">Additional details for this document</p>
              </div>
            </header>
            <div className="p-6 space-y-5">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                  <CreditCard size={13}/> Payment method
                </label>
                <select
                  className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm focus:ring-2 ${accent.ring} outline-none`}
                  value={formData.paymentMethod || ''}
                  onChange={(e) => setFormData({...formData, paymentMethod: e.target.value as any})}
                >
                  <option value="">Select payment method...</option>
                  <option value="CASH">💵 Cash</option>
                  <option value="BANK_TRANSFER">🏦 Bank Transfer</option>
                  <option value="MOBILE_MONEY">📱 Mobile Money</option>
                  <option value="CARD">💳 Credit/Debit Card</option>
                  <option value="CHEQUE">📝 Cheque</option>
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1.5">
                  <StickyNote size={13}/> Notes / Terms
                </label>
                <textarea 
                  className={`w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white h-28 text-sm focus:ring-2 ${accent.ring} outline-none resize-y`}
                  placeholder="Payment terms, delivery instructions..."
                  value={formData.notes || ''}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                />
              </div>
            </div>
          </div>

          {/* Sticky totals card */}
          <aside className="lg:col-span-2">
            <div className="lg:sticky lg:top-4 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
              <header className={`px-6 py-4 bg-gradient-to-r ${accent.from} ${accent.via} ${accent.to} text-white`}>
                <div className="flex items-center gap-2">
                  <Sparkles size={16}/>
                  <h3 className="font-semibold">Summary</h3>
                </div>
              </header>
              <div className="p-6 space-y-3 text-sm">
                <div className="flex justify-between text-gray-600 dark:text-gray-300">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium">{formatCurrency(formData.subtotal || 0, formData.currency)}</span>
                </div>
                {/* Global discount */}
                <div className="flex justify-between items-center text-gray-600 dark:text-gray-300">
                  <span className="flex items-center gap-1.5"><Percent size={12}/> Discount</span>
                  <div className="flex items-center gap-1">
                    <select
                      className="border border-gray-300 dark:border-gray-600 rounded-md px-1 py-1 bg-gray-50 dark:bg-gray-900 dark:text-white text-xs outline-none"
                      value={formData.discountType || ''}
                      onChange={(e) => {
                        const newType = (e.target.value || undefined) as 'PERCENT' | 'AMOUNT' | undefined;
                        recalculateTotals(formData.items || [], undefined, { type: newType, value: formData.discountValue || 0 });
                      }}
                    >
                      <option value="">None</option>
                      <option value="PERCENT">%</option>
                      <option value="AMOUNT">{formData.currency}</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!formData.discountType}
                      className="w-20 text-right border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm outline-none disabled:opacity-50"
                      value={formData.discountValue ?? 0}
                      onChange={(e) => {
                        const newValue = parseFloat(e.target.value) || 0;
                        recalculateTotals(formData.items || [], undefined, { type: formData.discountType, value: newValue });
                      }}
                    />
                  </div>
                </div>
                {(formData.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-red-600 dark:text-red-400 text-xs">
                    <span>Discount amount</span>
                    <span className="tabular-nums font-medium">- {formatCurrency(formData.discountAmount || 0, formData.currency)}</span>
                  </div>
                )}
                {!isOrder && (
                  <>
                    <div className="flex justify-between items-center text-gray-600 dark:text-gray-300">
                      <span className="flex items-center gap-1.5"><Percent size={12}/> Tax rate</span>
                      <div className="flex items-center gap-1">
                        <input 
                          type="number" 
                          min="0" 
                          max="100" 
                          step="0.1"
                          className={`w-20 text-right border border-gray-300 dark:border-gray-600 rounded-md px-2 py-1 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm focus:ring-2 ${accent.ring} outline-none`}
                          value={formData.taxRate || 0}
                          onChange={(e) => {
                              const newTaxRate = parseFloat(e.target.value) || 0;
                              recalculateTotals(formData.items || [], newTaxRate);
                          }}
                        />
                        <span className="text-gray-500">%</span>
                      </div>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Tax amount</span>
                      <span className="tabular-nums font-medium">{formatCurrency(formData.taxAmount || 0, formData.currency)}</span>
                    </div>
                  </>
                )}
                <div className="border-t border-dashed border-gray-200 dark:border-gray-700 pt-4">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Grand total</span>
                    <span className={`text-3xl font-bold tabular-nums ${accent.text}`}>
                      {formatCurrency(formData.total || 0, formData.currency)}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1 text-right">
                    {itemCount} {itemCount === 1 ? 'line item' : 'line items'} · {formData.currency}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="p-4 bg-gray-50 dark:bg-gray-900/40 border-t border-gray-200 dark:border-gray-700 space-y-2">
                <button 
                  onClick={saveInvoice}
                  className={`w-full flex items-center justify-center gap-2 text-white px-6 py-3 rounded-lg font-bold shadow-lg transition-all hover:shadow-xl hover:scale-[1.02] ${accent.btn}`}
                >
                  <Save size={16} />
                  {formData.id ? 'Update' : 'Save'} {isOrder ? 'Order' : 'Invoice'}
                </button>
                <button 
                  onClick={() => setView('LIST')}
                  className="w-full px-6 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 font-medium text-sm transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </section>
      </div>
        );
      })()}
    </div>
  );
};
