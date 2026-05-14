
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Company, Invoice, Partner, Product, Expense, Payment, CompanySettings, DocumentSettings, ApprovalNotification, DeliveryNote, NormalizedInvoiceData, DGIApiConfig } from './types';
import { transformKeysToCamel } from './utils/dataTransformers';
// Import API services (NO MORE MOCK DATA)
import { 
  invoicesAPI, 
  partnersAPI, 
  productsAPI, 
  expensesAPI, 
  paymentsAPI, 
  deliveryNotesAPI,
  settingsAPI,
  workflowAPI,
  dgiAPI
} from './services/api';
import { notificationsAPI } from './api/notifications';
// Import authentication context
import { useTenantAuth } from './services/TenantAuthContextAPI';
// Import data transformers
import { mapCompanySettingsFromDB, mapDocumentSettingsFromDB } from './utils/dataTransformers';

// WorkflowRule interface
export interface WorkflowRule {
  id: string;
  role: string;
  approverId: string;
  threshold: number;
  level: number; // 1 = premier niveau, 2 = deuxième niveau, etc.
}

export interface ApprovalHistoryEntry {
  level: number;
  approvedBy: string;
  approvedById: string;
  approvedAt: string;
  ruleId: string;
}

export interface WorkflowSettings {
  tenantId: string;  // 🔒 CRITICAL: Tenant isolation
  autoApproveLimit: number;
  rules: WorkflowRule[];
  // Separate rules for Purchase Orders
  purchaseAutoApproveLimit: number;
  purchaseRules: WorkflowRule[];
  // Separate rules for Expenses
  expenseAutoApproveLimit: number;
  expenseRules: WorkflowRule[];
}

// Document sequence counters per tenant
export interface DocumentSequences {
  invoices: number;      // INV-YYYY-XXXX
  quotes: number;        // QUO-YYYY-XXXX
  orders: number;        // ORD-YYYY-XXXX
  payments: number;      // PAY-YYYY-XXXX
  expenses: number;      // EXP-YYYY-XXXX
  deliveryNotes: number; // DN-YYYY-XXXX
  lastYear: number;      // Year of last sequence reset
}

interface DataContextType {
  companies: Company[];
  setCompanies: React.Dispatch<React.SetStateAction<Company[]>>;
  partners: Partner[];
  setPartners: React.Dispatch<React.SetStateAction<Partner[]>>;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  invoices: Invoice[];
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  // Notifications
  approvalNotifications: ApprovalNotification[];
  setApprovalNotifications: React.Dispatch<React.SetStateAction<ApprovalNotification[]>>;
  // Delivery Notes
  deliveryNotes: DeliveryNote[];
  setDeliveryNotes: React.Dispatch<React.SetStateAction<DeliveryNote[]>>;
  // Settings (Multi-tenant arrays)
  allCompanySettings: CompanySettings[];
  setAllCompanySettings: React.Dispatch<React.SetStateAction<CompanySettings[]>>;
  allDocSettings: DocumentSettings[];
  setAllDocSettings: React.Dispatch<React.SetStateAction<DocumentSettings[]>>;
  // Workflow Settings - Multi-tenant (one config per tenant)
  allWorkflowSettings: WorkflowSettings[];
  setAllWorkflowSettings: React.Dispatch<React.SetStateAction<WorkflowSettings[]>>;
  // Backward compatibility getters
  companySettings: CompanySettings;
  docSettings: DocumentSettings;
  workflowSettings: WorkflowSettings;
  // DGI Normalized Invoices
  normalizedInvoices: NormalizedInvoiceData[];
  setNormalizedInvoices: React.Dispatch<React.SetStateAction<NormalizedInvoiceData[]>>;
  // DGI API Configs - Multi-tenant (one config per tenant)
  allDgiApiConfigs: DGIApiConfig[];
  setAllDgiApiConfigs: React.Dispatch<React.SetStateAction<DGIApiConfig[]>>;
  // Tenant Filtering
  activeTenantId: string | null;
  setActiveTenantId: React.Dispatch<React.SetStateAction<string | null>>;
  getFilteredPartners: () => Partner[];
  getFilteredInvoices: () => Invoice[];
  getFilteredExpenses: () => Expense[];
  getFilteredPayments: () => Payment[];
  getFilteredDeliveryNotes: () => DeliveryNote[];
  getFilteredProducts: () => Product[];
  getFilteredApprovalNotifications: () => ApprovalNotification[];
  getFilteredWorkflowSettings: () => WorkflowSettings | null;
  getFilteredCompanySettings: () => CompanySettings;
  getFilteredDocSettings: () => DocumentSettings;
  getFilteredNormalizedInvoices: () => NormalizedInvoiceData[];
  getFilteredDgiApiConfig: () => DGIApiConfig | null;
  // 🔢 Document numbering (async to load fresh data)
  generateDocumentNumber: (type: 'invoices' | 'quotes' | 'orders' | 'payments' | 'expenses' | 'deliveryNotes', prefix?: string) => Promise<string>;
  // 🔄 API data loading
  loadInvoicesFromAPI: (tenantId?: string) => Promise<void>;
  loadPartnersFromAPI: () => Promise<void>;
  loadProductsFromAPI: () => Promise<void>;
  loadExpensesFromAPI: () => Promise<void>;
  loadPaymentsFromAPI: () => Promise<void>;
  loadDeliveryNotesFromAPI: () => Promise<void>;
  loadCompanySettingsFromAPI: () => Promise<void>;
  loadDocumentSettingsFromAPI: () => Promise<void>;
  loadAllDataFromAPI: () => Promise<void>;
  loadNotificationsFromAPI: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  isLoadingInvoices: boolean;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {

  // � Authentication context
  const { isAuthenticated } = useTenantAuth();

  // �🚀 API-FIRST: All data loaded from backend (NO localStorage, NO mock data)
  const [companies, setCompanies] = useState<Company[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  // --- NOTIFICATIONS STATE ---
  const [approvalNotifications, setApprovalNotifications] = useState<ApprovalNotification[]>([]);

  // --- DELIVERY NOTES STATE ---
  const [deliveryNotes, setDeliveryNotes] = useState<DeliveryNote[]>([]);

  // --- SETTINGS STATE (Multi-tenant) - Loaded from API ---
  const [allCompanySettings, setAllCompanySettings] = useState<CompanySettings[]>([]);

  const [allDocSettings, setAllDocSettings] = useState<DocumentSettings[]>([]);

  // --- WORKFLOW SETTINGS STATE (Multi-tenant) ---
  const [allWorkflowSettings, setAllWorkflowSettings] = useState<WorkflowSettings[]>([]);

  // --- DGI NORMALIZED INVOICES STATE ---
  const [normalizedInvoices, setNormalizedInvoices] = useState<NormalizedInvoiceData[]>([]);

  // 🔧 DGI API Configs - Multi-tenant array (one config per tenant)
  const [allDgiApiConfigs, setAllDgiApiConfigs] = useState<DGIApiConfig[]>([]);

  // 🔢 --- DOCUMENT SEQUENCE COUNTERS (PER TENANT) ---
  const [documentSequences, setDocumentSequences] = useState<Record<string, DocumentSequences>>({});

  // 🚀 Document sequences, normalized invoices, and DGI configs now stored in backend

  // 🔢 Generate sequential document number (async - loads fresh data)
  const generateDocumentNumber = async (
    type: 'invoices' | 'quotes' | 'orders' | 'payments' | 'expenses' | 'deliveryNotes',
    prefix?: string
  ): Promise<string> => {
    if (!activeTenantId) {
      console.warn('⚠️ No active tenant for document numbering, using fallback');
      return `${prefix || 'DOC'}-${new Date().getFullYear()}-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;
    }

    const currentYear = new Date().getFullYear();
    
    // 🎨 Use Document Settings for prefixes (if available and not overridden)
    let docPrefix = prefix;
    
    if (!docPrefix) {
      // If no prefix provided, get from docSettings
      const settingsPrefixes = {
        invoices: docSettings.invoicePrefix?.replace(/-$/, '') || 'INV',
        quotes: docSettings.quotePrefix?.replace(/-$/, '') || 'QUO',
        orders: docSettings.orderPrefix?.replace(/-$/, '') || 'PO',
        payments: 'PAY',
        expenses: 'EXP',
        deliveryNotes: docSettings.deliveryNotePrefix?.replace(/-$/, '') || 'DN'
      };
      docPrefix = settingsPrefixes[type];
      console.log(`📋 Using prefix from docSettings: "${docPrefix}" for type: ${type}`);
    } else {
      // Remove trailing dash if present to avoid double dashes
      docPrefix = docPrefix.replace(/-$/, '');
    }
    
    // 🔄 Load fresh data from API to get accurate max number
    let freshData: any[] = [];
    
    try {
      if (type === 'invoices' || type === 'quotes' || type === 'orders') {
        const response = await invoicesAPI.list();
        freshData = (response && Array.isArray(response.data)) ? response.data : (Array.isArray(response) ? response : []);
        // 🔒 Filter by tenant - API returns snake_case field names
        freshData = freshData.filter(inv => inv.tenant_id === activeTenantId || inv.tenantId === activeTenantId);
        console.log(`📋 Loaded ${freshData.length} invoices for tenant ${activeTenantId}`);
      } else if (type === 'payments') {
        const response = await paymentsAPI.list();
        freshData = (response && Array.isArray(response.data)) ? response.data : (Array.isArray(response) ? response : []);
        freshData = freshData.filter(pay => pay.tenant_id === activeTenantId || pay.tenantId === activeTenantId);
      } else if (type === 'expenses') {
        const response = await expensesAPI.list();
        freshData = (response && Array.isArray(response.data)) ? response.data : (Array.isArray(response) ? response : []);
        freshData = freshData.filter(exp => exp.tenant_id === activeTenantId || exp.tenantId === activeTenantId);
      } else if (type === 'deliveryNotes') {
        const response = await deliveryNotesAPI.list();
        freshData = (response && Array.isArray(response.data)) ? response.data : (Array.isArray(response) ? response : []);
        freshData = freshData.filter(dn => dn.tenant_id === activeTenantId || dn.tenantId === activeTenantId);
      }
    } catch (error) {
      console.error('❌ Failed to load data for numbering, using fallback:', error);
    }
    
    // Extract the highest number for this document type from this year's data
    const extractNumber = (reference: string): number => {
      // Match pattern: PREFIX-YYYY-NNNN
      const pattern = new RegExp(`^${docPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-${currentYear}-(\\d+)$`);
      const match = reference?.match(pattern);
      if (match) {
        return parseInt(match[1]);
      }
      return 0;
    };

    const maxNumber = Math.max(0, ...freshData.map(item => extractNumber(item.reference)));

    // Increment to get next number
    const nextNumber = maxNumber + 1;
    const number = nextNumber.toString().padStart(4, '0');
    const reference = `${docPrefix}-${currentYear}-${number}`;
    
    console.log(`🔢 Generated document number: ${reference} (max found: ${maxNumber}, next: ${nextNumber}, tenant: ${activeTenantId})`);
    
    return reference;
  };

  // 🚀 NO MORE localStorage - ALL data (including settings) comes from API

  // --- TENANT FILTERING STATE ---
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState<boolean>(false);

  // 🔄 Load invoices from backend API
  const loadInvoicesFromAPI = async (tenantId?: string) => {
    try {
      setIsLoadingInvoices(true);
      console.log('🔄 Loading invoices from API...', { tenantId: tenantId || 'all' });
      
      const response = await invoicesAPI.list();
      console.log('📦 API Response:', response);
      
      let rawData: any[] = [];
      if (response && Array.isArray(response.data)) {
        console.log('✅ Using response.data format');
        rawData = response.data;
      } else if (Array.isArray(response)) {
        console.log('✅ Using direct array format');
        rawData = response;
      } else {
        console.warn('⚠️ API returned unexpected format:', response);
        return;
      }
      
      console.log(`📊 Raw data: ${rawData.length} invoices`);
      
      // Transform snake_case to camelCase
      const transformedData = transformKeysToCamel<Invoice[]>(rawData);
      console.log('✅ Transformation completed');
      
      // Convert numeric fields from strings to numbers and map item fields
      transformedData.forEach((invoice, index) => {
        // Convert invoice numeric fields from strings to numbers
        invoice.total = typeof invoice.total === 'string' ? parseFloat(invoice.total) || 0 : (invoice.total || 0);
        invoice.subtotal = typeof invoice.subtotal === 'string' ? parseFloat(invoice.subtotal) || 0 : (invoice.subtotal || 0);
        invoice.taxAmount = typeof invoice.taxAmount === 'string' ? parseFloat(invoice.taxAmount) || 0 : (invoice.taxAmount || 0);
        invoice.discount = typeof invoice.discount === 'string' ? parseFloat(invoice.discount) || 0 : invoice.discount;
        invoice.tax = typeof invoice.tax === 'string' ? parseFloat(invoice.tax) || 0 : invoice.tax;
        
        // Compute taxRate from stored subtotal and taxAmount (not stored in DB)
        if (invoice.subtotal > 0 && invoice.taxAmount > 0) {
          invoice.taxRate = Math.round((invoice.taxAmount / invoice.subtotal) * 100 * 100) / 100;
        } else {
          invoice.taxRate = invoice.type === 'ORDER' ? 0 : 16; // Default: 0% for orders, 16% for invoices
        }
        
        // Fix invoice items mapping: description->productName, lineTotal->total
        if (invoice.items && Array.isArray(invoice.items)) {
          invoice.items = invoice.items.map((item: any) => ({
            ...item,
            productName: item.description || item.productName || '',
            total: typeof item.lineTotal === 'string' ? parseFloat(item.lineTotal) || 0 : (item.lineTotal || item.total || 0),
            unitPrice: typeof item.unitPrice === 'string' ? parseFloat(item.unitPrice) || 0 : (item.unitPrice || 0),
            quantity: typeof item.quantity === 'string' ? parseFloat(item.quantity) || 0 : (item.quantity || 0)
          }));
          console.log(`   Invoice ${index + 1} (${invoice.reference}): ${invoice.items.length} items mapped`);
        }
      });
      
      console.log(`✅ Loaded ${transformedData.length} invoices from API (transformed to camelCase)`);
      console.log('📄 Sample invoice:', transformedData[0]);
      
      // Debug: Check if approvalHistory is present
      const withApprovalHistory = transformedData.filter(inv => inv.approvalHistory && inv.approvalHistory.length > 0);
      console.log(`📋 Invoices with approvalHistory: ${withApprovalHistory.length}`);
      if (withApprovalHistory.length > 0) {
        console.log('   Sample:', withApprovalHistory[0].reference, withApprovalHistory[0].approvalHistory);
      }
      
      setInvoices(transformedData);
    } catch (error) {
      console.error('❌ Failed to load invoices from API:', error);
      console.log('📦 Falling back to mock data');
      // Keep existing mock data on error
    } finally {
      setIsLoadingInvoices(false);
    }
  };

  // 🔄 Load partners from backend API
  const loadPartnersFromAPI = async () => {
    try {
      console.log('🔄 Loading partners from API...');
      const response = await partnersAPI.list();
      // response is { success: true, data: [...] }
      if (response && Array.isArray(response.data)) {
        console.log(`✅ Loaded ${response.data.length} partners from API`);
        setPartners(response.data);
      } else if (Array.isArray(response)) {
        // Fallback if response is already an array
        console.log(`✅ Loaded ${response.length} partners from API`);
        setPartners(response);
      }
    } catch (error) {
      console.error('❌ Failed to load partners from API:', error);
    }
  };

  // 🔄 Load products from backend API
  const loadProductsFromAPI = async () => {
    try {
      console.log('🔄 Loading products from API...');
      const response = await productsAPI.list();
      
      let rawData: any[] = [];
      if (response && Array.isArray(response.data)) {
        console.log('✅ Using response.data format');
        rawData = response.data;
      } else if (Array.isArray(response)) {
        console.log('✅ Using direct array format');
        rawData = response;
      } else {
        console.warn('⚠️ API returned unexpected format:', response);
        return;
      }
      
      // Transform backend format to frontend Product interface
      const transformedProducts = rawData.map(p => ({
        id: p.id,
        sku: p.sku || '',
        name: p.name,
        stockLevel: p.stock_quantity || 0,
        minStock: p.min_stock_level || 0,
        priceDetails: {
          cost: parseFloat(p.cost_price) || 0,
          selling: parseFloat(p.unit_price) || 0
        },
        unit: p.unit || 'pcs',
        tenantId: p.tenant_id
      }));
      
      console.log(`✅ Loaded ${transformedProducts.length} products from API`);
      setProducts(transformedProducts);
    } catch (error) {
      console.error('❌ Failed to load products from API:', error);
    }
  };

  // 🔄 Load expenses from backend API
  const loadExpensesFromAPI = async () => {
    try {
      console.log('🔄 Loading expenses from API...');
      const response = await expensesAPI.list();
      
      let rawData: any[] = [];
      if (response && Array.isArray(response.data)) {
        console.log('✅ Using response.data format');
        rawData = response.data;
      } else if (Array.isArray(response)) {
        console.log('✅ Using direct array format');
        rawData = response;
      } else {
        console.warn('⚠️ API returned unexpected format:', response);
        return;
      }
      
      console.log(`📊 Raw data: ${rawData.length} expenses`);
      
      // Transform snake_case to camelCase
      const transformedData = transformKeysToCamel<Expense[]>(rawData);
      console.log('✅ Transformation completed');
      console.log(`✅ Loaded ${transformedData.length} expenses from API`);
      
      setExpenses(transformedData);
    } catch (error) {
      console.error('❌ Failed to load expenses from API:', error);
      setExpenses([]);
    }
  };

  // 🔄 Load payments from backend API
  const loadPaymentsFromAPI = async () => {
    try {
      console.log('� Loading payments from API...');
      const response = await paymentsAPI.list();
      if (response && Array.isArray(response.data)) {
        console.log(`✅ Loaded ${response.data.length} payments from API`);
        setPayments(response.data);
      } else if (Array.isArray(response)) {
        console.log(`✅ Loaded ${response.length} payments from API`);
        setPayments(response);
      }
    } catch (error) {
      console.error('❌ Failed to load payments from API:', error);
    }
  };

  // 🔄 Load delivery notes from backend API
  const loadDeliveryNotesFromAPI = async () => {
    try {
      console.log('🔄 Loading delivery notes from API...');
      const response = await deliveryNotesAPI.list();
      
      let rawData: any[] = [];
      if (response && Array.isArray(response.data)) {
        console.log('✅ Using response.data format');
        rawData = response.data;
      } else if (Array.isArray(response)) {
        console.log('✅ Using direct array format');
        rawData = response;
      } else {
        console.warn('⚠️ API returned unexpected format:', response);
        return;
      }
      
      console.log(`📊 Raw data: ${rawData.length} delivery notes`);
      
      // Transform snake_case to camelCase
      const transformedData = transformKeysToCamel<DeliveryNote[]>(rawData);
      console.log('✅ Transformation completed');
      console.log(`✅ Loaded ${transformedData.length} delivery notes from API`);
      
      setDeliveryNotes(transformedData);
    } catch (error) {
      console.error('❌ Failed to load delivery notes from API:', error);
    }
  };

  // 🔄 Load normalized invoices from backend API
  const loadNormalizedInvoicesFromAPI = async () => {
    try {
      console.log('🔄 Loading normalized invoices from API...');
      const response = await dgiAPI.listNormalized();
      const data = Array.isArray(response) ? response : (response?.data || []);
      console.log(`✅ Loaded ${data.length} normalized invoices from API`);
      setNormalizedInvoices(data);
    } catch (error) {
      console.error('❌ Failed to load normalized invoices from API:', error);
      setNormalizedInvoices([]);
    }
  };

  // 🔄 Load company settings from backend API
  const loadCompanySettingsFromAPI = async () => {
    try {
      console.log('🔄 Loading company settings from API...');
      const response = await settingsAPI.getCompany();
      if (response) {
        console.log('✅ Loaded company settings from API:', response);
        // Transform snake_case to camelCase
        const settings = mapCompanySettingsFromDB(response);
        setAllCompanySettings([settings]);
      }
    } catch (error) {
      console.error('❌ Failed to load company settings from API:', error);
    }
  };

  // 🔄 Load document settings from backend API
  const loadDocumentSettingsFromAPI = async () => {
    try {
      console.log('🔄 Loading document settings from API...');
      const response = await settingsAPI.getDocuments();
      if (response) {
        console.log('✅ Loaded document settings from API:', response);
        // Transform snake_case to camelCase
        const settings = mapDocumentSettingsFromDB(response);
        setAllDocSettings([settings]);
      }
    } catch (error) {
      console.error('❌ Failed to load document settings from API:', error);
    }
  };

  // 🔄 Load all data from API
  const loadAllDataFromAPI = async () => {
    console.log('🔄 Loading all data from backend API...');
    await Promise.all([
      loadInvoicesFromAPI(),
      loadPartnersFromAPI(),
      loadProductsFromAPI(),
      loadExpensesFromAPI(),
      loadPaymentsFromAPI(),
      loadDeliveryNotesFromAPI(),
      loadCompanySettingsFromAPI(),
      loadDocumentSettingsFromAPI(),
      loadNotificationsFromAPI(),
      loadWorkflowSettingsFromAPI(),
      loadNormalizedInvoicesFromAPI() // 🆕 Load normalized invoices from DB
    ]);
    console.log('✅ All data loaded from API');
  };

  // 📬 Load approval notifications from API
  const loadNotificationsFromAPI = async () => {
    try {
      console.log('📬 Loading notifications from API...');
      const notifications = await notificationsAPI.list();
      setApprovalNotifications(notifications);
      console.log(`✅ Loaded ${notifications.length} notifications from API`);
    } catch (error) {
      console.error('❌ Failed to load notifications from API:', error);
    }
  };

  // � Refresh notifications manually (exposed for manual refresh)
  const refreshNotifications = async () => {
    await loadNotificationsFromAPI();
  };

  // 🔔 Auto-refresh notifications every 60 seconds
  useEffect(() => {
    if (!isAuthenticated) return;

    // Refresh immediately on mount
    loadNotificationsFromAPI();

    // Set up interval for auto-refresh
    const notificationRefreshInterval = setInterval(() => {
      loadNotificationsFromAPI();
    }, 60000); // 60 seconds

    // Cleanup interval on unmount
    return () => {
      clearInterval(notificationRefreshInterval);
    };
  }, [isAuthenticated, activeTenantId]);
  // 🔄 Auto-refresh invoices and critical data every 60 seconds
  useEffect(() => {
    if (!isAuthenticated || !activeTenantId) return;

    // Set up interval for auto-refresh
    const dataRefreshInterval = setInterval(() => {
      // Refresh invoices (includes status updates and approval history)
      loadInvoicesFromAPI();
      // Refresh payments
      loadPaymentsFromAPI();
      // Refresh delivery notes
      loadDeliveryNotesFromAPI();
    }, 60000); // 60 seconds

    // Cleanup interval on unmount
    return () => {
      clearInterval(dataRefreshInterval);
    };
  }, [isAuthenticated, activeTenantId]);
  // �🔐 Load workflow settings from API
  const loadWorkflowSettingsFromAPI = async () => {
    try {
      console.log('🔐 Loading workflow rules from API...');
      const response = await workflowAPI.listRules();
      const rules = response.data || response || [];
      console.log('Raw workflow rules from API:', rules);
      
      // Transform rules to WorkflowSettings format
      if (rules && rules.length > 0) {
        // Get tenant ID from first rule or use current active tenant
        const tenantId = rules[0].tenant_id || activeTenantId || '';
        
        // Separate rules by entity_type
        const invoiceRules = rules.filter((rule: any) => 
          rule.entity_type === 'INVOICE' || rule.entity_type === 'invoice'
        );
        const orderRules = rules.filter((rule: any) => 
          rule.entity_type === 'ORDER' || rule.entity_type === 'order' || rule.entity_type === 'PURCHASE_ORDER'
        );
        const expenseRules = rules.filter((rule: any) => 
          rule.entity_type === 'EXPENSE' || rule.entity_type === 'expense'
        );
        
        console.log('📋 Rules by type:', {
          invoiceRules: invoiceRules.length,
          orderRules: orderRules.length,
          expenseRules: expenseRules.length
        });
        
        // Check if workflow is enabled (at least one active rule)
        const hasActiveInvoiceRules = invoiceRules.some((rule: any) => rule.is_active);
        const hasActiveOrderRules = orderRules.some((rule: any) => rule.is_active);
        
        // Calculate auto-approve limit from the minimum threshold of active rules
        const getAutoApproveLimit = (rules: any[]) => {
          const activeRules = rules.filter((rule: any) => rule.is_active !== false);
          if (activeRules.length === 0) return 0;
          
          const thresholds = activeRules
            .map((rule: any) => rule.condition?.threshold || 0)
            .filter((t: number) => t > 0);
          
          // Auto-approve limit is the minimum threshold minus 0.01
          // If no thresholds defined, no auto-approve
          return thresholds.length > 0 ? Math.min(...thresholds) : 0;
        };
        
        const workflowSettings: WorkflowSettings = {
          tenantId,
          // Sales Invoice settings
          autoApproveLimit: getAutoApproveLimit(invoiceRules),
          rules: invoiceRules.map((rule: any) => ({
            id: rule.id,
            role: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].role : 'Manager',
            approverName: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].name : '',
            approverId: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].userId : '',
            threshold: rule.condition?.threshold || 0,
            level: rule.priority || 1,
            isActive: rule.is_active !== false
          })),
          // Purchase Order settings
          purchaseAutoApproveLimit: getAutoApproveLimit(orderRules),
          purchaseRules: orderRules.map((rule: any) => ({
            id: rule.id,
            role: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].role : 'Manager',
            approverName: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].name : '',
            approverId: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].userId : '',
            threshold: rule.condition?.threshold || 0,
            level: rule.priority || 1,
            isActive: rule.is_active !== false
          })),
          // Expense settings
          expenseAutoApproveLimit: getAutoApproveLimit(expenseRules),
          expenseRules: expenseRules.map((rule: any) => ({
            id: rule.id,
            role: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].role : 'Manager',
            approverName: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].name : '',
            approverId: rule.approvers && rule.approvers.length > 0 ? rule.approvers[0].userId : '',
            threshold: rule.condition?.threshold || 0,
            level: rule.priority || 1,
            isActive: rule.is_active !== false
          }))
        };
        
        setAllWorkflowSettings([workflowSettings]);
        console.log(`✅ Loaded workflow rules from API:`, {
          invoiceRules: workflowSettings.rules.length,
          purchaseRules: workflowSettings.purchaseRules.length,
          expenseRules: workflowSettings.expenseRules.length
        });
      } else {
        console.log('ℹ️ No workflow rules found for this tenant');
        setAllWorkflowSettings([]);
      }
    } catch (error) {
      console.error('❌ Failed to load workflow settings from API:', error);
    }
  };

  // 🚀 Load data from API ONLY when authenticated
  useEffect(() => {
    // 🔐 Guard 1: Check authentication status
    if (!isAuthenticated) {
      console.log('⏸️ Skipping data load - user not authenticated yet');
      return;
    }

    // 🔐 Guard 2: Check JWT token exists
    const token = localStorage.getItem('lumina_auth_token');
    if (!token) {
      console.log('⏸️ Skipping data load - no JWT token found');
      return;
    }

    // ✅ Safe to load data
    console.log('🚀 User authenticated - Loading all data from API...');
    loadAllDataFromAPI();
  }, [isAuthenticated]); // Load when authentication status changes

  // Auto-reload data when activeTenantId changes (only if authenticated)
  useEffect(() => {
    // 🔐 Guard: Only reload if authenticated and tenantId is set
    if (!isAuthenticated || !activeTenantId) {
      console.log('⏸️ Skipping tenant data reload - not authenticated or no tenant ID');
      return;
    }

    console.log(`🔄 Tenant changed to ${activeTenantId}, reloading data from API...`);
    loadAllDataFromAPI();
  }, [activeTenantId, isAuthenticated]); // Reload when tenant changes (and authenticated)

  // Filtering functions for multi-tenant isolation
  const getFilteredPartners = (): Partner[] => {
    if (!activeTenantId) return partners; // Admin sees all
    return partners.filter(p => p.tenantId === activeTenantId);
  };

  const getFilteredInvoices = (): Invoice[] => {
    if (!activeTenantId) return invoices; // Admin sees all
    return invoices.filter(i => i.tenantId === activeTenantId);
  };

  const getFilteredExpenses = (): Expense[] => {
    if (!activeTenantId) return expenses; // Admin sees all
    return expenses.filter(e => e.tenantId === activeTenantId);
  };

  const getFilteredPayments = (): Payment[] => {
    if (!activeTenantId) return payments; // Admin sees all
    return payments.filter(p => p.tenantId === activeTenantId);
  };

  const getFilteredDeliveryNotes = (): DeliveryNote[] => {
    if (!activeTenantId) return deliveryNotes; // Admin sees all
    return deliveryNotes.filter(d => d.tenantId === activeTenantId);
  };

  const getFilteredProducts = (): Product[] => {
    if (!activeTenantId) return products; // Admin sees all
    return products.filter(p => p.tenantId === activeTenantId);
  };

  const getFilteredApprovalNotifications = (): ApprovalNotification[] => {
    if (!activeTenantId) return approvalNotifications; // Admin sees all
    return approvalNotifications.filter(n => n.tenantId === activeTenantId);
  };

  const getFilteredWorkflowSettings = (): WorkflowSettings | null => {
    if (!activeTenantId) return null; // Admin mode - no specific workflow
    // Find workflow settings for the active tenant
    const settings = allWorkflowSettings.find(ws => ws.tenantId === activeTenantId);
    return settings || null;
  };

  const getFilteredNormalizedInvoices = (): NormalizedInvoiceData[] => {
    if (!activeTenantId) return normalizedInvoices; // Admin sees all
    return normalizedInvoices.filter(n => n.tenantId === activeTenantId);
  };

  // 🔧 Get DGI API Config for current tenant
  const getFilteredDgiApiConfig = (): DGIApiConfig | null => {
    if (!activeTenantId) return null; // Admin mode - no specific config
    // Find config for the active tenant
    const config = allDgiApiConfigs.find(c => c.tenantId === activeTenantId);
    return config || null;
  };

  const getFilteredCompanySettings = (): CompanySettings => {
    if (!activeTenantId) {
      // Admin mode or no tenant: return first available or default
      return allCompanySettings[0] || {
        tenantId: '',
        name: 'Default Company',
        email: 'contact@company.com',
        phone: '',
        address: '',
        logoUrl: '',
        rccm: '',
        idNat: '',
        nif: '',
        tvaNum: '',
        capitalSocial: '',
        bankReference: ''
      };
    }
    const settings = allCompanySettings.find(s => s.tenantId === activeTenantId);
    if (settings) return settings;
    
    // Create default settings for new tenant
    const defaultSettings: CompanySettings = {
      tenantId: activeTenantId,
      name: 'New Company',
      email: 'contact@company.com',
      phone: '',
      address: '',
      logoUrl: '',
      rccm: '',
      idNat: '',
      nif: '',
      tvaNum: '',
      capitalSocial: '',
      bankReference: ''
    };
    setAllCompanySettings([...allCompanySettings, defaultSettings]);
    return defaultSettings;
  };

  const getFilteredDocSettings = (): DocumentSettings => {
    if (!activeTenantId) {
      // Admin mode or no tenant: return first available or default
      return allDocSettings[0] || {
        tenantId: '',
        primaryColor: '#4f46e5',
        showTaxColumn: true,
        showDiscountColumn: true,
        footerNotes: 'Thank you for your business.',
        invoicePrefix: 'INV',
        quotePrefix: 'QT',
        orderPrefix: 'CMD',
        invoiceCounter: 1,
        quoteCounter: 1,
        orderCounter: 1,
        invoiceTemplate: 'MODERN_ORANGE',
        quoteTemplate: 'MODERN_ORANGE',
        templateStyle: 'MODERN_ORANGE'
      };
    }
    const settings = allDocSettings.find(s => s.tenantId === activeTenantId);
    if (settings) return settings;
    
    // Create default settings for new tenant
    const defaultSettings: DocumentSettings = {
      tenantId: activeTenantId,
      primaryColor: '#4f46e5',
      showTaxColumn: true,
      showDiscountColumn: true,
      footerNotes: 'Thank you for your business.',
      invoicePrefix: 'INV',
      quotePrefix: 'QT',
      orderPrefix: 'PO',
      deliveryNotePrefix: 'DN',
      invoiceCounter: 1,
      quoteCounter: 1,
      orderCounter: 1,
      deliveryNoteCounter: 1,
      invoiceTemplate: 'MODERN_ORANGE',
      quoteTemplate: 'MODERN_ORANGE',
      templateStyle: 'MODERN_ORANGE'
    };
    setAllDocSettings([...allDocSettings, defaultSettings]);
    return defaultSettings;
  };

  // Backward compatibility: expose current tenant's settings
  const companySettings = getFilteredCompanySettings();
  const docSettings = getFilteredDocSettings();
  const workflowSettings: WorkflowSettings = getFilteredWorkflowSettings() || {
    tenantId: activeTenantId || '',
    autoApproveLimit: 0, // No auto-approve if no rules defined
    rules: [],
    purchaseAutoApproveLimit: 0, // No auto-approve if no rules defined
    purchaseRules: [],
    expenseAutoApproveLimit: 0,
    expenseRules: []
  };

  return (
    <DataContext.Provider value={{
      companies, setCompanies,
      partners, setPartners,
      products, setProducts,
      invoices, setInvoices,
      expenses, setExpenses,
      payments, setPayments,
      approvalNotifications, setApprovalNotifications,
      deliveryNotes, setDeliveryNotes,
      // Settings (backward compatibility + new multi-tenant arrays)
      allCompanySettings, setAllCompanySettings,
      allDocSettings, setAllDocSettings,
      allWorkflowSettings, setAllWorkflowSettings,
      companySettings, // Computed from getFilteredCompanySettings()
      docSettings, // Computed from getFilteredDocSettings()
      workflowSettings, // Computed from getFilteredWorkflowSettings()
      normalizedInvoices, setNormalizedInvoices,
      // DGI API Configs - Multi-tenant
      allDgiApiConfigs, setAllDgiApiConfigs,
      // Tenant filtering
      activeTenantId, setActiveTenantId,
      getFilteredPartners,
      getFilteredInvoices,
      getFilteredExpenses,
      getFilteredPayments,
      getFilteredDeliveryNotes,
      getFilteredProducts,
      getFilteredApprovalNotifications,
      getFilteredWorkflowSettings,
      getFilteredCompanySettings,
      getFilteredDocSettings,
      getFilteredNormalizedInvoices,
      getFilteredDgiApiConfig,
      // 🔢 Document numbering
      generateDocumentNumber,
      // 🔄 API data loading
      loadInvoicesFromAPI,
      loadPartnersFromAPI,
      loadProductsFromAPI,
      loadExpensesFromAPI,
      loadPaymentsFromAPI,
      loadDeliveryNotesFromAPI,
      loadCompanySettingsFromAPI,
      loadDocumentSettingsFromAPI,
      loadWorkflowSettingsFromAPI,
      loadAllDataFromAPI,
      loadNotificationsFromAPI,
      refreshNotifications,
      isLoadingInvoices
    }}>
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
