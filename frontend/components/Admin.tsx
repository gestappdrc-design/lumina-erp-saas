
import React, { useState, useEffect, useRef } from 'react';
import { Company, LicenseTier, TenantUser, TenantRole, TenantFeature } from '../types';
import { useData } from '../DataContext';
import { useTenantConfig } from '../TenantConfigContext';
import { useLanguage } from '../i18n/LanguageContext';
import { tenantsAPI, usersAPI, licensesAPI, rolesAPI } from '../services/api';
import { 
  Building2, Key, Users, CheckCircle, XCircle, 
  Plus, Settings, Shield, UserPlus, Lock, X, Save, 
  Edit, Trash2, ToggleLeft, ToggleRight, MoreHorizontal,
  Check, AlertCircle, Copy, Clock, RefreshCw, Search, Loader2,
  LayoutDashboard, FileText, Truck, CreditCard, Package, Wallet, ShieldCheck
} from 'lucide-react';

// --- TYPES ---

interface AccessPermission {
  id: string;
  module: string;
  category: string;
  action: string;
  description: string;
}

interface AccessGroup {
  module: string;
  icon: string;
  permissions: {
    category: string;
    actions: {
      id: string;
      action: string;
      description: string;
    }[];
  }[];
}

interface License {
  key: string;
  tier: LicenseTier;
  status: 'AVAILABLE' | 'ASSIGNED';
  tenantId?: string;
  generatedAt: string;
  durationMonths: number; // Duration of validity in months
}

// --- ACCESS PERMISSIONS STRUCTURE ---
const ACCESS_PERMISSIONS: AccessGroup[] = [
  {
    module: 'Dashboard',
    icon: 'LayoutDashboard',
    permissions: [
      {
        category: 'Viewing',
        actions: [
          { id: 'dashboard.view', action: 'View Dashboard', description: 'Access to main dashboard' },
          { id: 'dashboard.view_statistics', action: 'View Statistics', description: 'View financial statistics and charts' },
          { id: 'dashboard.view_notifications', action: 'View Notifications', description: 'Access approval notifications' },
        ]
      }
    ]
  },
  {
    module: 'Partners',
    icon: 'Users',
    permissions: [
      {
        category: 'Management',
        actions: [
          { id: 'partners.view', action: 'View Partners', description: 'View list of customers and suppliers' },
          { id: 'partners.create', action: 'Create Partner', description: 'Add new customers or suppliers' },
          { id: 'partners.edit', action: 'Edit Partner', description: 'Modify partner information' },
          { id: 'partners.delete', action: 'Delete Partner', description: 'Remove partners from system' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'partners.export', action: 'Export Partners', description: 'Export partner list to CSV' },
          { id: 'partners.import', action: 'Import Partners', description: 'Import partners from CSV file' },
          { id: 'partners.view_statement', action: 'View Statement', description: 'View partner account statement' },
        ]
      }
    ]
  },
  {
    module: 'Invoices & Orders',
    icon: 'FileText',
    permissions: [
      {
        category: 'Sales Documents',
        actions: [
          { id: 'invoices.sales.view', action: 'View Sales Invoices', description: 'View invoices, quotes, proformas' },
          { id: 'invoices.sales.create', action: 'Create Sales Documents', description: 'Create invoices, quotes, proformas' },
          { id: 'invoices.sales.edit', action: 'Edit Sales Documents', description: 'Modify sales documents (draft only)' },
          { id: 'invoices.sales.delete', action: 'Delete Sales Documents', description: 'Delete sales invoices' },
          { id: 'invoices.sales.approve', action: 'Approve Sales Documents', description: 'Approve invoices for validation' },
          { id: 'invoices.sales.cancel', action: 'Cancel Sales Documents', description: 'Cancel validated invoices' },
        ]
      },
      {
        category: 'Purchase Orders',
        actions: [
          { id: 'invoices.purchase.view', action: 'View Purchase Orders', description: 'View purchase orders' },
          { id: 'invoices.purchase.create', action: 'Create Purchase Orders', description: 'Create new purchase orders' },
          { id: 'invoices.purchase.edit', action: 'Edit Purchase Orders', description: 'Modify purchase orders' },
          { id: 'invoices.purchase.delete', action: 'Delete Purchase Orders', description: 'Delete purchase orders' },
          { id: 'invoices.purchase.approve', action: 'Approve Purchase Orders', description: 'Approve orders for validation' },
          { id: 'invoices.purchase.cancel', action: 'Cancel Purchase Orders', description: 'Cancel validated orders' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'invoices.convert_to_invoice', action: 'Convert to Invoice', description: 'Convert quotes/proformas to invoices' },
          { id: 'invoices.download_pdf', action: 'Download PDF', description: 'Download document as PDF' },
          { id: 'invoices.print', action: 'Print Documents', description: 'Print invoices and orders' },
          { id: 'invoices.export', action: 'Export Data', description: 'Export invoice list to CSV' },
          { id: 'invoices.import', action: 'Import Data', description: 'Import invoices from CSV' },
        ]
      }
    ]
  },
  {
    module: 'Delivery Notes',
    icon: 'Truck',
    permissions: [
      {
        category: 'Management',
        actions: [
          { id: 'delivery.view', action: 'View Delivery Notes', description: 'View all delivery notes' },
          { id: 'delivery.create', action: 'Create Delivery Note', description: 'Create new delivery notes' },
          { id: 'delivery.edit', action: 'Edit Delivery Note', description: 'Modify delivery notes' },
          { id: 'delivery.delete', action: 'Delete Delivery Note', description: 'Remove delivery notes' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'delivery.download_pdf', action: 'Download PDF', description: 'Download delivery note as PDF' },
          { id: 'delivery.print', action: 'Print Delivery Note', description: 'Print delivery notes' },
          { id: 'delivery.export', action: 'Export Delivery Notes', description: 'Export delivery notes to CSV' },
        ]
      }
    ]
  },
  {
    module: 'Payments',
    icon: 'CreditCard',
    permissions: [
      {
        category: 'Management',
        actions: [
          { id: 'payments.view', action: 'View Payments', description: 'View all payment records' },
          { id: 'payments.create', action: 'Create Payment', description: 'Record new payments' },
          { id: 'payments.edit', action: 'Edit Payment', description: 'Modify payment information' },
          { id: 'payments.delete', action: 'Delete Payment', description: 'Remove payment records' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'payments.validate', action: 'Validate Payment', description: 'Validate pending payments' },
          { id: 'payments.export', action: 'Export Payments', description: 'Export payment data to CSV' },
        ]
      }
    ]
  },
  {
    module: 'Inventory',
    icon: 'Package',
    permissions: [
      {
        category: 'Products',
        actions: [
          { id: 'inventory.products.view', action: 'View Products', description: 'View product catalog' },
          { id: 'inventory.products.create', action: 'Create Product', description: 'Add new products' },
          { id: 'inventory.products.edit', action: 'Edit Product', description: 'Modify product information' },
          { id: 'inventory.products.delete', action: 'Delete Product', description: 'Remove products' },
        ]
      },
      {
        category: 'Stock Management',
        actions: [
          { id: 'inventory.stock.view', action: 'View Stock Levels', description: 'View stock quantities' },
          { id: 'inventory.stock.adjust', action: 'Adjust Stock', description: 'Manual stock adjustments' },
          { id: 'inventory.stock.transfer', action: 'Transfer Stock', description: 'Transfer between warehouses' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'inventory.export', action: 'Export Inventory', description: 'Export inventory data' },
          { id: 'inventory.import', action: 'Import Inventory', description: 'Import products from CSV' },
        ]
      }
    ]
  },
  {
    module: 'Expenses',
    icon: 'Wallet',
    permissions: [
      {
        category: 'Management',
        actions: [
          { id: 'expenses.view', action: 'View Expenses', description: 'View all expenses' },
          { id: 'expenses.create', action: 'Create Expense', description: 'Record new expenses' },
          { id: 'expenses.edit', action: 'Edit Expense', description: 'Modify expense information (draft/rejected only)' },
          { id: 'expenses.delete', action: 'Delete Expense', description: 'Remove expense records (draft/rejected only)' },
        ]
      },
      {
        category: 'Approval Workflow',
        actions: [
          { id: 'expenses.submit', action: 'Submit for Approval', description: 'Submit expenses for approval workflow' },
          { id: 'expenses.approve', action: 'Approve Expenses', description: 'Approve pending expenses at assigned level' },
          { id: 'expenses.reject', action: 'Reject Expenses', description: 'Reject expenses with comment' },
          { id: 'expenses.view_history', action: 'View Approval History', description: 'View approval history and audit trail' },
        ]
      },
      {
        category: 'Actions',
        actions: [
          { id: 'expenses.export', action: 'Export Expenses', description: 'Export expense data to Excel' },
        ]
      }
    ]
  },
  {
    module: 'API Keys',
    icon: 'Key',
    permissions: [
      {
        category: 'Management',
        actions: [
          { id: 'apikeys.view', action: 'View API Keys', description: 'View API key list' },
          { id: 'apikeys.create', action: 'Generate API Key', description: 'Create new API keys' },
          { id: 'apikeys.revoke', action: 'Revoke API Key', description: 'Revoke existing API keys' },
          { id: 'apikeys.manage_permissions', action: 'Manage Key Permissions', description: 'Configure API key permissions' },
        ]
      }
    ]
  },
  {
    module: 'Settings',
    icon: 'Settings',
    permissions: [
      {
        category: 'Company Settings',
        actions: [
          { id: 'settings.company.view', action: 'View Company Info', description: 'View company settings' },
          { id: 'settings.company.edit', action: 'Edit Company Info', description: 'Modify company information' },
        ]
      },
      {
        category: 'Document Settings',
        actions: [
          { id: 'settings.documents.view', action: 'View Document Settings', description: 'View document configuration' },
          { id: 'settings.documents.edit', action: 'Edit Document Settings', description: 'Modify document templates and settings' },
        ]
      },
      {
        category: 'Workflow Settings',
        actions: [
          { id: 'settings.workflow.view', action: 'View Workflow Rules', description: 'View approval workflows' },
          { id: 'settings.workflow.edit', action: 'Edit Workflow Rules', description: 'Configure approval rules and thresholds' },
        ]
      },
      {
        category: 'Tax Settings',
        actions: [
          { id: 'settings.tax.view', action: 'View Tax Settings', description: 'View tax configuration' },
          { id: 'settings.tax.edit', action: 'Edit Tax Settings', description: 'Modify tax rates and rules' },
        ]
      },
      {
        category: 'DGI/API Settings',
        actions: [
          { id: 'settings.dgi.view', action: 'View DGI Settings', description: 'View DGI API configuration' },
          { id: 'settings.dgi.edit', action: 'Edit DGI Settings', description: 'Configure DGI API credentials' },
        ]
      }
    ]
  },
  {
    module: 'SaaS Admin',
    icon: 'ShieldCheck',
    permissions: [
      {
        category: 'Tenant Management',
        actions: [
          { id: 'admin.tenants.view', action: 'View Tenants', description: 'View all tenant companies' },
          { id: 'admin.tenants.create', action: 'Create Tenant', description: 'Add new tenant company' },
          { id: 'admin.tenants.edit', action: 'Edit Tenant', description: 'Modify tenant information' },
          { id: 'admin.tenants.delete', action: 'Delete Tenant', description: 'Remove tenant companies' },
        ]
      },
      {
        category: 'User Management',
        actions: [
          { id: 'admin.users.view', action: 'View Users', description: 'View tenant users' },
          { id: 'admin.users.create', action: 'Create User', description: 'Add new users to tenant' },
          { id: 'admin.users.edit', action: 'Edit User', description: 'Modify user information' },
          { id: 'admin.users.delete', action: 'Delete User', description: 'Remove users' },
          { id: 'admin.users.reset_password', action: 'Reset User Password', description: 'Reset user passwords' },
        ]
      },
      {
        category: 'Role Management',
        actions: [
          { id: 'admin.roles.view', action: 'View Roles', description: 'View user roles' },
          { id: 'admin.roles.create', action: 'Create Role', description: 'Create new roles' },
          { id: 'admin.roles.edit', action: 'Edit Role', description: 'Modify role permissions' },
          { id: 'admin.roles.delete', action: 'Delete Role', description: 'Remove roles' },
        ]
      },
      {
        category: 'License Management',
        actions: [
          { id: 'admin.licenses.view', action: 'View Licenses', description: 'View license keys' },
          { id: 'admin.licenses.generate', action: 'Generate License', description: 'Generate new license keys' },
          { id: 'admin.licenses.assign', action: 'Assign License', description: 'Assign licenses to tenants' },
          { id: 'admin.licenses.revoke', action: 'Revoke License', description: 'Revoke tenant licenses' },
        ]
      }
    ]
  }
];

const INITIAL_ROLES: TenantRole[] = [
  { 
    id: 'r1',
    tenantId: '',
    name: 'Admin', 
    permissions: [
      // Full access to all modules
      'dashboard.view', 'dashboard.view_statistics', 'dashboard.view_notifications',
      'partners.view', 'partners.create', 'partners.edit', 'partners.delete', 'partners.export', 'partners.import', 'partners.view_statement',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.delete', 'invoices.sales.approve', 'invoices.sales.cancel',
      'invoices.purchase.view', 'invoices.purchase.create', 'invoices.purchase.edit', 'invoices.purchase.delete', 'invoices.purchase.approve', 'invoices.purchase.cancel',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export', 'invoices.import',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.delete', 'delivery.download_pdf', 'delivery.print', 'delivery.export',
      'payments.view', 'payments.create', 'payments.edit', 'payments.delete', 'payments.validate', 'payments.export',
      'inventory.products.view', 'inventory.products.create', 'inventory.products.edit', 'inventory.products.delete',
      'inventory.stock.view', 'inventory.stock.adjust', 'inventory.stock.transfer', 'inventory.export', 'inventory.import',
      'expenses.view', 'expenses.create', 'expenses.edit', 'expenses.delete', 'expenses.submit', 'expenses.approve', 'expenses.reject', 'expenses.view_history', 'expenses.export',
      'apikeys.view', 'apikeys.create', 'apikeys.revoke', 'apikeys.manage_permissions',
      'settings.company.view', 'settings.company.edit', 'settings.documents.view', 'settings.documents.edit',
      'settings.workflow.view', 'settings.workflow.edit', 'settings.tax.view', 'settings.tax.edit',
      'settings.dgi.view', 'settings.dgi.edit',
      'admin.tenants.view', 'admin.tenants.create', 'admin.tenants.edit', 'admin.tenants.delete',
      'admin.users.view', 'admin.users.create', 'admin.users.edit', 'admin.users.delete', 'admin.users.reset_password',
      'admin.roles.view', 'admin.roles.create', 'admin.roles.edit', 'admin.roles.delete',
      'admin.licenses.view', 'admin.licenses.generate', 'admin.licenses.assign', 'admin.licenses.revoke'
    ]
  },
  { 
    id: 'r2',
    tenantId: '',
    name: 'Accountant', 
    permissions: [
      // Financial operations focused
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view', 'partners.create', 'partners.edit', 'partners.view_statement',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.approve',
      'invoices.purchase.view', 'invoices.purchase.create', 'invoices.purchase.edit',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export',
      'delivery.view', 'delivery.create', 'delivery.download_pdf', 'delivery.export',
      'payments.view', 'payments.create', 'payments.edit', 'payments.validate', 'payments.export',
      'expenses.view', 'expenses.create', 'expenses.edit', 'expenses.submit', 'expenses.approve', 'expenses.reject', 'expenses.view_history', 'expenses.export',
      'settings.company.view', 'settings.documents.view', 'settings.tax.view', 'settings.dgi.view'
    ]
  },
  { 
    id: 'r3',
    tenantId: '',
    name: 'Sales Manager', 
    permissions: [
      // Sales and customer focused
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view', 'partners.create', 'partners.edit', 'partners.export', 'partners.view_statement',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.approve',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.download_pdf', 'delivery.export',
      'payments.view',
      'inventory.products.view', 'inventory.stock.view',
      'settings.company.view'
    ]
  },
  { 
    id: 'r4',
    tenantId: '',
    name: 'Warehouse Manager', 
    permissions: [
      // Inventory and stock focused
      'dashboard.view',
      'inventory.products.view', 'inventory.products.create', 'inventory.products.edit',
      'inventory.stock.view', 'inventory.stock.adjust', 'inventory.stock.transfer',
      'inventory.export', 'inventory.import',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.download_pdf', 'delivery.print', 'delivery.export',
      'invoices.purchase.view', 'invoices.purchase.create',
      'partners.view'
    ]
  },
  { 
    id: 'r5',
    tenantId: '',
    name: 'Viewer', 
    permissions: [
      // Read-only access
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view',
      'invoices.sales.view', 'invoices.purchase.view', 'invoices.download_pdf',
      'delivery.view', 'delivery.download_pdf',
      'payments.view',
      'inventory.products.view', 'inventory.stock.view',
      'expenses.view',
      'settings.company.view', 'settings.documents.view'
    ]
  }
];

// Feature template used to initialize tenant-specific features in config modal
const FEATURES_TEMPLATE: TenantFeature[] = [
    { id: 'f1', name: 'Invoicing Module', desc: 'Create and send invoices', active: true },
    { id: 'f2', name: 'Inventory Management', desc: 'Track stock and products', active: true },
    { id: 'f3', name: 'Partners Directory', desc: 'Manage clients and suppliers', active: true },
    { id: 'f4', name: 'API Access', desc: 'Allow external integrations', active: false },
    { id: 'f5', name: 'Custom Reports', desc: 'Advanced analytics builder', active: false },
    { id: 'f6', name: 'White Labeling', desc: 'Remove SaaS branding', active: false },
    { id: 'f7', name: 'Expense Approval Workflow', desc: 'Multi-level expense approval with notifications', active: true }
];

export const AdminModule: React.FC = () => {
    const { t } = useLanguage();
    const { companies, setCompanies } = useData();
    const { initializeConfig, getAvailableModules } = useTenantConfig();
    
    const [licenses, setLicenses] = useState<License[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    
    // Main Modal States
    const [showAddTenant, setShowAddTenant] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState<Company | null>(() => {
        // Restore selected tenant from localStorage
        return null;
    });
    const [tenantUsersMap, setTenantUsersMap] = useState<Record<string, TenantUser[]>>({});
    const [tenantRolesMap, setTenantRolesMap] = useState<Record<string, TenantRole[]>>({});
    const [configTab, setConfigTab] = useState<'USERS' | 'ROLES' | 'ACCESS' | 'LICENSE'>('USERS');

    // Removed all localStorage-based tenantUsersMap/tenantRolesMap. Use only API-driven state.
    // Removed all localStorage-based tenantUsersMap/tenantRolesMap. Use only API-driven state.

    // Tenant Config Data State (Local to modal)
    const [tenantUsers, setTenantUsers] = useState<TenantUser[]>([]);
    const [tenantRoles, setTenantRoles] = useState<TenantRole[]>([]);
    const [tenantFeatures, setTenantFeatures] = useState<TenantFeature[]>([]);
    const [isSavingConfig, setIsSavingConfig] = useState(false);

    // Sub-Modals State
    const [showUserModal, setShowUserModal] = useState(false);
    const [showRoleModal, setShowRoleModal] = useState(false);
    const [showEditUserModal, setShowEditUserModal] = useState(false);
    const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState<TenantUser | null>(null);

    // Role Management State
    const [showEditRoleModal, setShowEditRoleModal] = useState(false);
    const [showDeleteRoleConfirm, setShowDeleteRoleConfirm] = useState(false);
    const [selectedRole, setSelectedRole] = useState<TenantRole | null>(null);
    const [roleToDelete, setRoleToDelete] = useState<TenantRole | null>(null);

    // License Management State
    const [showDeleteLicenseConfirm, setShowDeleteLicenseConfirm] = useState(false);
    const [licenseToDelete, setLicenseToDelete] = useState<License | null>(null);

    // 🔥 Refs to prevent syncing empty data on initial load
    const isInitialLoadUsers = useRef(true);
    const isInitialLoadRoles = useRef(true);
    const hasLoadedUsersMapFromStorage = useRef(false);
    const hasLoadedRolesMapFromStorage = useRef(false);

    // Forms State
    const [newUserForm, setNewUserForm] = useState({ name: '', email: '', roleId: '', password: '' });
    const [editUserForm, setEditUserForm] = useState({ name: '', email: '', role: '' });
    const [resetPasswordForm, setResetPasswordForm] = useState({ newPassword: '' });
    const [newRoleForm, setNewRoleForm] = useState({ name: '', permissions: [] as string[] });
    const [editRoleForm, setEditRoleForm] = useState({ name: '', permissions: [] as string[] });
    const [newTenant, setNewTenant] = useState({
        name: '',
        email: ''
    });
    const [selectedLicenseKey, setSelectedLicenseKey] = useState<string>(''); // For Add Tenant
    
    // License Generator State
    const [genLicenseForm, setGenLicenseForm] = useState({ tier: LicenseTier.TRIAL, count: 1, durationMonths: 1 });

    // Delete Confirmation Modal State
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [tenantToDelete, setTenantToDelete] = useState<Company | null>(null);

    // Edit Tenant Modal State
    const [showEditTenant, setShowEditTenant] = useState(false);
    const [editTenantForm, setEditTenantForm] = useState({ name: '', email: '' });
    const [tenantToEdit, setTenantToEdit] = useState<Company | null>(null);

    // Toast State
    const [showToast, setShowToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);

    // --- EFFECTS ---

    // ✅ Load tenants from API on component mount
    useEffect(() => {
        const loadTenants = async () => {
            try {
                const response = await tenantsAPI.list();
                const apiTenants = response.data || response;
                
                // Load users to get count per tenant
                const usersResponse = await usersAPI.list();
                const allUsers = usersResponse.data || usersResponse;
                
                // Transform API tenants to Company format
                const formattedTenants = apiTenants.map((tenant: any) => {
                    // Count users for this tenant
                    const userCount = allUsers.filter((user: any) => user.tenant_id === tenant.id).length;
                    
                    // Format expiration date if exists
                    let expiresAt = '';
                    if (tenant.subscription_expires_at) {
                        const date = new Date(tenant.subscription_expires_at);
                        expiresAt = date.toISOString().split('T')[0]; // YYYY-MM-DD format
                    }
                    
                    return {
                        id: tenant.id,
                        name: tenant.name,
                        email: tenant.email || '',
                        licenseTier: tenant.subscription_plan || 'FREE',
                        licenseKey: tenant.license_key || '',
                        expiresAt: expiresAt,
                        active: tenant.is_active !== false,
                        usersCount: userCount
                    };
                });
                
                setCompanies(formattedTenants);
            } catch (error: any) {
                console.error('❌ [ADMIN] Error loading tenants:', error);
                showNotification(error.message || 'Erreur lors du chargement des tenants', 'error');
            }
        };
        
        loadTenants();
    }, []); // Run once on mount

    // ✅ Load licenses from API on component mount
    useEffect(() => {
        const loadLicenses = async () => {
            try {
                const response = await licensesAPI.list();
                const apiLicenses = response.data || response;
                
                // Transform API licenses to License format
                const formattedLicenses = apiLicenses.map((license: any) => ({
                    key: license.license_key,
                    tier: license.tier,
                    status: license.status,
                    assignedTo: license.tenant_id || undefined,
                    durationMonths: license.duration_months,
                    expiresAt: license.expires_at ? new Date(license.expires_at).toISOString().split('T')[0] : undefined
                }));
                
                setLicenses(formattedLicenses);
            } catch (error: any) {
                console.error('❌ [ADMIN] Error loading licenses:', error);
                // Don't show notification for license loading errors (non-critical)
            }
        };
        
        loadLicenses();
    }, []); // Run once on mount

    // Synchronize tenant data with license pool
    // 🔥 FIX: Split into two separate effects to avoid React warning
    useEffect(() => {
        const syncTenantData = () => {
            const today = new Date().toISOString().split('T')[0];
            const licensesToUpdate: Array<{ key: string; status: 'AVAILABLE' | 'ASSIGNED'; tenantId?: string }> = [];
            
            // First pass: collect license updates needed
            companies.forEach(company => {
                if (!company.licenseKey) return;
                
                const licenseExists = licenses.find(l => l.key === company.licenseKey);
                
                // Fix AVAILABLE licenses that should be ASSIGNED
                if (licenseExists && licenseExists.status === 'AVAILABLE') {
                    licensesToUpdate.push({
                        key: company.licenseKey,
                        status: 'ASSIGNED',
                        tenantId: company.id
                    });
                }
                
                // Free expired licenses
                if (company.expiresAt && company.expiresAt < today && licenseExists) {
                    licensesToUpdate.push({
                        key: company.licenseKey,
                        status: 'AVAILABLE',
                        tenantId: undefined
                    });
                }
            });
            
            // Update licenses if needed (separate from company updates)
            if (licensesToUpdate.length > 0) {
                setLicenses(prevLicenses => prevLicenses.map(l => {
                    const update = licensesToUpdate.find(u => u.key === l.key);
                    return update ? { ...l, ...update } : l;
                }));
            }
            
            // Second pass: update companies
            setCompanies(prevCompanies => {
                let hasChanges = false;
                const updatedCompanies = prevCompanies.map(company => {
                    // Check if license exists in pool
                    const licenseExists = company.licenseKey 
                        ? licenses.find(l => l.key === company.licenseKey)
                        : null;

                    // If license doesn't exist in pool, revoke it
                    if (company.licenseKey && !licenseExists) {
                        hasChanges = true;
                        return {
                            ...company,
                            licenseKey: undefined,
                            licenseTier: undefined,
                            expiresAt: undefined,
                            active: false
                        };
                    }

                    // Check for expired licenses
                    if (company.expiresAt && company.expiresAt < today) {
                        hasChanges = true;
                        return {
                            ...company,
                            licenseKey: undefined,
                            licenseTier: undefined,
                            expiresAt: undefined,
                            active: false
                        };
                    }

                    // Sync license tier from pool if different
                    if (licenseExists && licenseExists.tier !== company.licenseTier) {
                        hasChanges = true;
                        return {
                            ...company,
                            licenseTier: licenseExists.tier
                        };
                    }

                    return company;
                });
                
                // Only return new array if there are actual changes
                return hasChanges ? updatedCompanies : prevCompanies;
            });
        };

        syncTenantData();
        const interval = setInterval(syncTenantData, 60000); // Run every minute
        return () => clearInterval(interval);
    }, [licenses]); // 🔥 FIXED: Removed 'companies' from deps to prevent infinite loop

    // ✅ Load users from API when tenant is selected
    useEffect(() => {
        const loadTenantUsers = async () => {
            if (!selectedTenant) return;
            
            try {
                console.log(`🔄 [ADMIN] Loading users for tenant ${selectedTenant.id}...`);
                const response = await usersAPI.list();
                const allUsers = response.data || response;
                
                // Filter users for this specific tenant
                const tenantSpecificUsers = allUsers.filter((user: any) => user.tenant_id === selectedTenant.id);
                
                // Transform API users to TenantUser format
                const formattedUsers = tenantSpecificUsers.map((user: any) => ({
                    id: user.id,
                    tenantId: user.tenant_id,
                    name: user.name,
                    email: user.email,
                    role: user.role || 'USER',
                    role_id: user.role_id, // UUID du rôle
                    status: user.is_active ? 'Active' : 'Inactive',
                    requirePasswordChange: false
                }));
                
                setTenantUsers(formattedUsers);
            } catch (error: any) {
                console.error('❌ [ADMIN] Error loading users:', error);
                showNotification(error.message || 'Erreur lors du chargement des utilisateurs', 'error');
            }
        };
        
        loadTenantUsers();
    }, [selectedTenant]);

    // ✅ Load roles from API when tenant is selected
    useEffect(() => {
        const loadTenantRoles = async () => {
            if (!selectedTenant) {
                console.log('⚠️ [ADMIN] No tenant selected, skipping role loading');
                return;
            }
            
            try {
                console.log(`🔄 [ADMIN] Loading roles for tenant ${selectedTenant.id}...`);
                console.log(`🔍 [ADMIN] Tenant name: ${selectedTenant.name}`);
                
                const apiRoles = await rolesAPI.list(selectedTenant.id);
                
                console.log(`📦 [ADMIN] API returned:`, apiRoles);
                console.log(`📊 [ADMIN] Number of roles: ${apiRoles?.length || 0}`);
                
                if (!apiRoles || apiRoles.length === 0) {
                    console.warn('⚠️ [ADMIN] No roles returned from API');
                    setTenantRoles([]);
                    return;
                }
                
                // Transform API roles to TenantRole format
                const formattedRoles = apiRoles.map((role: any) => {
                    console.log(`  → Formatting role: ${role.name} (${role.id})`);
                    return {
                        id: role.id,
                        tenantId: role.tenant_id,
                        name: role.name,
                        permissions: role.permissions || []
                    };
                });
                
                console.log(`✅ [ADMIN] Formatted roles:`, formattedRoles);
                
                setTenantRoles(formattedRoles);
                
                // Also update the tenantRolesMap for consistency
                setTenantRolesMap(prev => ({
                    ...prev,
                    [selectedTenant.id]: formattedRoles
                }));
                
                console.log(`✅ [ADMIN] Loaded ${formattedRoles.length} roles for tenant ${selectedTenant.id}`);
                console.log(`📋 [ADMIN] Current tenantRoles state will be updated to:`, formattedRoles);
            } catch (error: any) {
                console.error('❌ [ADMIN] Error loading roles:', error);
                console.error('❌ [ADMIN] Error details:', error.response?.data || error.message);
                showNotification(error.message || 'Erreur lors du chargement des rôles', 'error');
            }
        };
        
        loadTenantRoles();
    }, [selectedTenant]);

    // 📝 Save selectedTenant to localStorage for persistence across page refreshes
    useEffect(() => {
        if (selectedTenant) {
            // Removed: localStorage persistence for selectedTenant. API-only mode.
        }
    }, [selectedTenant]);

    // �🔥 REMOVED: localStorage auto-sync - now using API for all data persistence

    // Sync user count when opening tenant config
    useEffect(() => {
        if (selectedTenant) {
            // Update the usersCount for the selected tenant based on tenantUsers
            setCompanies(prevCompanies => prevCompanies.map(c => 
                c.id === selectedTenant.id 
                    ? { ...c, usersCount: tenantUsers.length }
                    : c
            ));
        }
    }, [tenantUsers, selectedTenant]);

    // Check for expired licenses on mount and periodically
    useEffect(() => {
        const checkExpirations = () => {
            const today = new Date().toISOString().split('T')[0];
            setCompanies(prevCompanies => prevCompanies.map(company => {
                if (company.expiresAt && company.expiresAt < today) {
                    // Automatically revoke license and suspend
                    return {
                        ...company,
                        licenseKey: undefined,
                        licenseTier: undefined,
                        expiresAt: undefined,
                        active: false
                    };
                }
                return company;
            }));
        };

        checkExpirations();
        const interval = setInterval(checkExpirations, 60000); // Run every minute
        return () => clearInterval(interval);
    }, []);

    // --- HELPERS ---

    const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
        setShowToast({ message, type });
        setTimeout(() => setShowToast(null), 3000);
    };

    // --- ACTIONS ---

    const filteredCompanies = companies.filter(c => 
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        (c.licenseKey && c.licenseKey.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const openConfig = (company: Company) => {
        // 🔥 Reset the sync flags to allow syncing after we set tenantUsers/tenantRoles
        isInitialLoadUsers.current = true;
        isInitialLoadRoles.current = true;
        
        setSelectedTenant(company);
        
        // 🔒 STRICT ISOLATION: Load ONLY existing tenant data, NEVER create default data
        // Each tenant must have its own isolated data - no cross-contamination
        const existingUsers = tenantUsersMap[company.id] || [];
        const existingRoles = tenantRolesMap[company.id] || [];
        
        // Verify all users belong to this tenant (strict validation)
        const validUsers = existingUsers.filter(u => {
            if (u.tenantId !== company.id) {
                console.error(`❌ DATA CONTAMINATION DETECTED: User ${u.email} belongs to tenant ${u.tenantId} but found in ${company.id}`);
                return false;
            }
            return true;
        });
        
        // Verify all roles belong to this tenant (strict validation)
        const validRoles = existingRoles.filter(r => {
            if (r.tenantId !== company.id) {
                console.error(`❌ DATA CONTAMINATION DETECTED: Role ${r.name} belongs to tenant ${r.tenantId} but found in ${company.id}`);
                return false;
            }
            return true;
        });
        
        setTenantUsers(validUsers);
        setTenantRoles(validRoles);
        
        // Adjust features based on tier for realism
        const isEnterprise = company.licenseTier === LicenseTier.ENTERPRISE;
        const features = FEATURES_TEMPLATE.map(f => ({
            ...f,
            active: f.name === 'White Labeling' && !isEnterprise ? false : f.active
        }));
        setTenantFeatures(features);
        setConfigTab('USERS');
    };

    const deleteTenant = (companyId: string) => {
        const company = companies.find(c => c.id === companyId);
        if (!company) return;

        setTenantToDelete(company);
        setShowDeleteConfirm(true);
    };

    const confirmDeleteTenant = async () => {
        if (!tenantToDelete) return;

        try {
            console.log(`🗑️ [ADMIN] Deleting tenant "${tenantToDelete.name}" (${tenantToDelete.id})...`);
            
            // Delete tenant via API (backend will cascade delete users)
            await tenantsAPI.delete(tenantToDelete.id);
            
            // Remove from local state for immediate UI update
            const updatedCompanies = companies.filter(c => c.id !== tenantToDelete.id);
            setCompanies(updatedCompanies);

            // If the company had a license, free it up (legacy - keeping for compatibility)
            if (tenantToDelete.licenseKey) {
                const updatedLicenses = licenses.map(lic => 
                    lic.key === tenantToDelete.licenseKey 
                        ? { ...lic, status: 'AVAILABLE' as const, tenantId: undefined }
                        : lic
                );
                setLicenses(updatedLicenses);
            }

            // Reset selectedTenant if it was the deleted one
            if (selectedTenant?.id === tenantToDelete.id) {
                setSelectedTenant(null);
                setTenantRoles([]);
                setTenantUsers([]);
            }

            // Reload tenants from API to ensure fresh data
            try {
                const apiTenants = await tenantsAPI.list();
                const usersResponse = await usersAPI.list();
                const allUsers = usersResponse.data || usersResponse;
                
                const formattedTenants = apiTenants.map((tenant: any) => {
                    const userCount = allUsers.filter((user: any) => user.tenant_id === tenant.id).length;
                    let expiresAt = '';
                    if (tenant.subscription_expires_at) {
                        const date = new Date(tenant.subscription_expires_at);
                        expiresAt = date.toISOString().split('T')[0];
                    }
                    return {
                        id: tenant.id,
                        name: tenant.name,
                        email: tenant.email || '',
                        licenseTier: tenant.subscription_plan || 'FREE',
                        licenseKey: tenant.license_key || '',
                        expiresAt: expiresAt,
                        active: tenant.is_active !== false,
                        usersCount: userCount
                    };
                });
                
                setCompanies(formattedTenants);
            } catch (error) {
                console.error('❌ [ADMIN] Error reloading tenants:', error);
            }

            console.log(`✅ [ADMIN] Tenant "${tenantToDelete.name}" deleted successfully from database`);
            showNotification(`Tenant "${tenantToDelete.name}" supprimé avec succès! 🗑️`, 'success');
            setShowDeleteConfirm(false);
            setTenantToDelete(null);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error deleting tenant:', error);
            showNotification(error.message || 'Erreur lors de la suppression du tenant', 'error');
        }
    };

    const openEditTenant = (company: Company) => {
        setTenantToEdit(company);
        setEditTenantForm({
            name: company.name,
            email: company.email || ''
        });
        setShowEditTenant(true);
    };

    const handleEditTenant = () => {
        if (!tenantToEdit) return;
        if (!editTenantForm.name.trim()) {
            showNotification('Company name is required', 'error');
            return;
        }
        if (editTenantForm.email && !editTenantForm.email.includes('@')) {
            showNotification('Please enter a valid email address', 'error');
            return;
        }

        const updatedCompanies = companies.map(c => 
            c.id === tenantToEdit.id 
                ? { ...c, name: editTenantForm.name, email: editTenantForm.email }
                : c
        );
        setCompanies(updatedCompanies);
        
        showNotification(`Tenant "${editTenantForm.name}" updated successfully`);
        setShowEditTenant(false);
        setTenantToEdit(null);
    };

    const handleSaveTenantConfig = () => {
        setIsSavingConfig(true);
        // Simulate API call to save configurations
        setTimeout(() => {
            setIsSavingConfig(false);
            setSelectedTenant(null);
            showNotification(`Configuration saved for ${selectedTenant?.name}`);
        }, 800);
    };

    const handleGenerateLicense = async () => {
        try {
            console.log(`🔄 [ADMIN] Generating ${genLicenseForm.count} license(s)...`);
            
            // Generate licenses via API
            const response = await licensesAPI.generate(
                genLicenseForm.tier,
                genLicenseForm.count,
                genLicenseForm.durationMonths
            );
            
            console.log('📦 [ADMIN] API Response:', response);
            
            const generatedLicenses = response.data || response.licenses || response || [];
            console.log('📋 [ADMIN] Generated licenses:', generatedLicenses);
            
            // Reload all licenses from API to ensure consistency
            const allLicensesResponse = await licensesAPI.list();
            const allLicenses = allLicensesResponse.data || allLicensesResponse || [];
            
            console.log('📊 [ADMIN] All licenses from API:', allLicenses);
            
            // Transform API licenses to License format
            const formattedLicenses = allLicenses.map((license: any) => ({
                key: license.license_key,
                tier: license.tier,
                status: license.status,
                assignedTo: license.tenant_id || undefined,
                durationMonths: license.duration_months,
                expiresAt: license.expires_at ? new Date(license.expires_at).toISOString().split('T')[0] : undefined
            }));
            
            setLicenses(formattedLicenses);
            
            console.log(`✅ [ADMIN] Generated ${generatedLicenses.length} license(s), total now: ${formattedLicenses.length}`);
            showNotification(`${generatedLicenses.length} licence(s) générée(s) avec succès!`, 'success');
        } catch (error: any) {
            console.error('❌ [ADMIN] Error generating licenses:', error);
            console.error('❌ [ADMIN] Error details:', error.response?.data || error.message);
            showNotification(error.response?.data?.message || error.message || 'Erreur lors de la génération des licences', 'error');
        }
    };

    const calculateExpirationDate = (months: number): string => {
        const date = new Date();
        date.setMonth(date.getMonth() + months);
        return date.toISOString().split('T')[0];
    };

    const handleAddTenant = async () => {
        if (!newTenant.name) {
            showNotification('Le nom du tenant est requis', 'error');
            return;
        }

        try {
            console.log(`🔄 [ADMIN] Creating tenant "${newTenant.name}"...`);
            
            // Find selected license (legacy - keeping for compatibility)
            const license = licenses.find(l => l.key === selectedLicenseKey);
            
            // Create tenant via API
            const response = await tenantsAPI.create({
                name: newTenant.name,
                slug: newTenant.name.toLowerCase().replace(/\s+/g, '-'),
                email: newTenant.email || undefined,
                is_active: true
            });
            
            // Transform API response to Company format for UI
            const tenant: Company = {
                id: response.id,
                name: response.name,
                email: response.email || undefined,
                licenseTier: license?.tier,
                licenseKey: license?.key,
                expiresAt: license ? calculateExpirationDate(license.durationMonths) : undefined,
                active: true,
                usersCount: 0
            };
            
            // Initialize tenant configuration
            if (tenant.licenseTier) {
                initializeConfig(tenant.id, tenant.licenseTier);
            }
            
            // Update local state for immediate UI update
            setCompanies([...companies, tenant]);
            
            // Update license status if one was selected
            if (license) {
                setLicenses(licenses.map(l => l.key === license.key ? { ...l, status: 'ASSIGNED', tenantId: tenant.id } : l));
            }
            
            console.log(`✅ [ADMIN] Tenant "${tenant.name}" created successfully in database`);
            showNotification(`Tenant "${tenant.name}" créé avec succès! 🎉`, 'success');
            setShowAddTenant(false);
            setNewTenant({ name: '', email: '' });
            setSelectedLicenseKey('');
        } catch (error: any) {
            console.error('❌ [ADMIN] Error creating tenant:', error);
            showNotification(error.message || 'Erreur lors de la création du tenant', 'error');
        }
    };

    const handleAssignLicense = async (companyId: string, key: string) => {
        try {
            const license = licenses.find(l => l.key === key);
            if(!license) return;

            console.log(`🔄 [ADMIN] Assigning license ${key} to tenant ${companyId}...`);

            // Assign license via API
            const response = await licensesAPI.assign(key, companyId);
            console.log('✅ [ADMIN] License assigned via API:', response);

            // Reload tenants from API to get updated subscription info
            const tenantsResponse = await tenantsAPI.list();
            const apiTenants = tenantsResponse.data || tenantsResponse;
            
            // Get user counts for each tenant
            const usersResponse = await usersAPI.list();
            const allUsers = usersResponse.data || usersResponse;
            
            const formattedTenants = apiTenants.map((tenant: any) => {
                const userCount = allUsers.filter((u: any) => u.tenant_id === tenant.id).length;
                
                // Format expiration date if exists
                let expiresAt = '';
                if (tenant.subscription_expires_at) {
                    const date = new Date(tenant.subscription_expires_at);
                    expiresAt = date.toISOString().split('T')[0]; // YYYY-MM-DD format
                }
                
                return {
                    id: tenant.id,
                    name: tenant.name,
                    email: tenant.email,
                    slug: tenant.slug,
                    licenseTier: tenant.subscription_plan || 'FREE',
                    licenseKey: tenant.license_key || '',
                    expiresAt: expiresAt,
                    active: tenant.is_active !== false,
                    usersCount: userCount
                };
            });
            setCompanies(formattedTenants);

            // Reload licenses from API
            const licensesResponse = await licensesAPI.list();
            const allLicenses = licensesResponse.data || licensesResponse || [];
            const formattedLicenses = allLicenses.map((l: any) => ({
                key: l.license_key,
                tier: l.tier,
                status: l.status,
                assignedTo: l.tenant_id || undefined,
                durationMonths: l.duration_months,
                expiresAt: l.expires_at ? new Date(l.expires_at).toISOString().split('T')[0] : undefined
            }));
            setLicenses(formattedLicenses);
            
            // Update local state for modal
            const updatedTenant = formattedTenants.find((t: any) => t.id === companyId);
            if (selectedTenant && selectedTenant.id === companyId && updatedTenant) {
                setSelectedTenant(updatedTenant);
            }
            
            console.log(`✅ [ADMIN] License ${key} assigned to tenant ${companyId}`);
            showNotification('Licence assignée avec succès!', 'success');
        } catch (error: any) {
            console.error('❌ [ADMIN] Error assigning license:', error);
            console.error('❌ [ADMIN] Error details:', error.response?.data || error.message);
            showNotification(error.response?.data?.message || error.message || 'Erreur lors de l\'assignation de la licence', 'error');
        }
    };

    const handleUnlinkLicense = async (companyId: string) => {
        try {
            const company = companies.find(c => c.id === companyId);
            if(!company || !company.licenseKey) return;

            console.log(`🔄 [ADMIN] Revoking license for tenant ${companyId}...`);

            // Find license by key to get its ID
            const license = licenses.find(l => l.key === company.licenseKey);
            if (!license) {
                showNotification('Licence introuvable', 'error');
                return;
            }

            // Get license ID from API
            const licenseResponse = await licensesAPI.getById(license.key);
            const licenseId = licenseResponse.data?.id || licenseResponse.id;

            // Revoke license via API
            await licensesAPI.revoke(licenseId);
            console.log(`✅ [ADMIN] License revoked via API`);

            // Reload tenants from API
            const tenantsResponse = await tenantsAPI.list();
            const apiTenants = tenantsResponse.data || tenantsResponse;
            
            const usersResponse = await usersAPI.list();
            const allUsers = usersResponse.data || usersResponse;
            
            const formattedTenants = apiTenants.map((tenant: any) => {
                const userCount = allUsers.filter((u: any) => u.tenant_id === tenant.id).length;
                
                // Format expiration date if exists
                let expiresAt = '';
                if (tenant.subscription_expires_at) {
                    const date = new Date(tenant.subscription_expires_at);
                    expiresAt = date.toISOString().split('T')[0]; // YYYY-MM-DD format
                }
                
                return {
                    id: tenant.id,
                    name: tenant.name,
                    email: tenant.email,
                    slug: tenant.slug,
                    licenseTier: tenant.subscription_plan || 'FREE',
                    licenseKey: tenant.license_key || '',
                    expiresAt: expiresAt,
                    active: tenant.is_active !== false,
                    usersCount: userCount
                };
            });
            setCompanies(formattedTenants);

            // Reload licenses from API
            const licensesResponse = await licensesAPI.list();
            const allLicenses = licensesResponse.data || licensesResponse || [];
            const formattedLicenses = allLicenses.map((l: any) => ({
                key: l.license_key,
                tier: l.tier,
                status: l.status,
                assignedTo: l.tenant_id || undefined,
                durationMonths: l.duration_months,
                expiresAt: l.expires_at ? new Date(l.expires_at).toISOString().split('T')[0] : undefined
            }));
            setLicenses(formattedLicenses);

            // Update local state for modal
            const updatedTenant = formattedTenants.find((t: any) => t.id === companyId);
            if (selectedTenant && selectedTenant.id === companyId && updatedTenant) {
                setSelectedTenant(updatedTenant);
            }

            console.log(`✅ [ADMIN] License revoked for tenant ${companyId}`);
            showNotification('Licence révoquée avec succès!', 'success');
        } catch (error: any) {
            console.error('❌ [ADMIN] Error revoking license:', error);
            console.error('❌ [ADMIN] Error details:', error.response?.data || error.message);
            showNotification(error.response?.data?.message || error.message || 'Erreur lors de la révocation de la licence', 'error');
        }
    };

    const handleAddUser = async () => {
        if(!newUserForm.name || !newUserForm.email || !newUserForm.password) {
            showNotification('Nom, Email et Mot de passe sont requis', 'error');
            return;
        }
        
        if (newUserForm.password.length < 6) {
            showNotification('Le mot de passe doit contenir au moins 6 caractères', 'error');
            return;
        }
        
        if (!selectedTenant) {
            showNotification('Aucun tenant sélectionné', 'error');
            return;
        }
        
        try {
            console.log(`🔄 [ADMIN] Creating user "${newUserForm.email}" for tenant ${selectedTenant.id}...`);
            
            // Create user via API (backend will hash password with bcrypt)
            const response = await usersAPI.create({
                tenant_id: selectedTenant.id,
                name: newUserForm.name,
                email: newUserForm.email,
                password: newUserForm.password, // Backend hashes with bcrypt
                role_id: newUserForm.roleId || null,
                is_active: true
            });
            
            // Transform API response to TenantUser format
            const userRole = tenantRoles.find(r => r.id === newUserForm.roleId);
            const user: TenantUser = {
                id: response.id,
                tenantId: selectedTenant.id,
                name: response.name,
                email: response.email,
                role: userRole?.name || 'No Role',
                password: '', // Password stored in database, not needed in UI
                status: 'Active',
                requirePasswordChange: true,
                createdAt: new Date().toISOString()
            };
            
            // Update local state for immediate UI update
            const updatedUsers = [...tenantUsers, user];
            setTenantUsers(updatedUsers);
            
            // Update usersCount for the current tenant
            setCompanies(companies.map(c => 
                c.id === selectedTenant.id 
                    ? { ...c, usersCount: updatedUsers.length }
                    : c
            ));
            
            console.log(`✅ [ADMIN] User "${user.email}" created successfully in database`);
            showNotification(`✅ Utilisateur "${user.name}" créé avec succès!\nMot de passe temporaire : ${newUserForm.password}\n(L'utilisateur devra le changer à la première connexion)`, 'success');
            setShowUserModal(false);
            setNewUserForm({ name: '', email: '', roleId: '', password: '' });
        } catch (error: any) {
            console.error('❌ [ADMIN] Error creating user:', error);
            showNotification(error.message || 'Erreur lors de la création de l\'utilisateur', 'error');
        }
    };

    const handleAddRole = async () => {
        if(!newRoleForm.name) {
            showNotification('Role name is required', 'error');
            return;
        }
        
        if (!selectedTenant) {
            showNotification('⚠️ Vous devez sélectionner un tenant avant de créer un rôle', 'error');
            return;
        }

        // Verify tenant still exists in the list
        const tenantExists = companies.some(c => c.id === selectedTenant.id);
        if (!tenantExists) {
            showNotification('⚠️ Le tenant sélectionné n\'existe plus. Veuillez en sélectionner un autre.', 'error');
            setSelectedTenant(null);
            return;
        }
        
        try {
            // Create role via API
            const createdRole = await rolesAPI.create({
                tenant_id: selectedTenant.id,
                name: newRoleForm.name,
                description: `Custom role for ${selectedTenant.name}`,
                permissions: newRoleForm.permissions
            });
            
            // Transform to TenantRole format
            const role: TenantRole = {
                id: createdRole.id,
                tenantId: createdRole.tenant_id,
                name: createdRole.name,
                permissions: createdRole.permissions || []
            };
            
            const updatedRoles = [...tenantRoles, role];
            setTenantRoles(updatedRoles);
            
            // Update tenantRolesMap
            setTenantRolesMap(prev => ({
                ...prev,
                [selectedTenant.id]: updatedRoles
            }));
            
            setShowRoleModal(false);
            setNewRoleForm({ name: '', permissions: [] });
            showNotification('✅ Nouveau rôle créé avec succès');
            
            console.log('✅ [ADMIN] Role created:', role.name);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error creating role:', error);
            showNotification(error.message || 'Erreur lors de la création du rôle', 'error');
        }
    };

    const togglePermission = (perm: string) => {
        const current = newRoleForm.permissions;
        if(current.includes(perm)) {
            setNewRoleForm({...newRoleForm, permissions: current.filter(p => p !== perm)});
        } else {
            setNewRoleForm({...newRoleForm, permissions: [...current, perm]});
        }
    };

    const toggleFeature = (id: string) => {
        setTenantFeatures(tenantFeatures.map(f => f.id === id ? { ...f, active: !f.active } : f));
    };

    const deleteUser = async (id: string) => {
        try {
            console.log(`🗑️ [ADMIN] Deleting user ${id}...`);
            
            // Delete user via API
            await usersAPI.delete(id);
            
            // Remove from local state for immediate UI update
            const updatedUsers = tenantUsers.filter(u => u.id !== id);
            setTenantUsers(updatedUsers);
            
            // Update usersCount for the current tenant
            if (selectedTenant) {
                setCompanies(prevCompanies => prevCompanies.map(c => 
                    c.id === selectedTenant.id 
                        ? { ...c, usersCount: updatedUsers.length }
                        : c
                ));
            }
            
            console.log(`✅ [ADMIN] User deleted successfully from database`);
            showNotification('Utilisateur supprimé avec succès! 🗑️', 'success');
        } catch (error: any) {
            console.error('❌ [ADMIN] Error deleting user:', error);
            showNotification(error.message || 'Erreur lors de la suppression de l\'utilisateur', 'error');
        }
    };

    const openEditUser = (user: TenantUser) => {
        setSelectedUser(user);
        setEditUserForm({ 
            name: user.name, 
            email: user.email, 
            role: user.role_id || user.role // Utiliser role_id (UUID) si disponible, sinon fallback sur role (ENUM)
        });
        setShowEditUserModal(true);
    };

    const handleEditUser = async () => {
        if (!selectedUser) return;
        if (!editUserForm.name || !editUserForm.email || !editUserForm.role) {
            showNotification('Tous les champs sont requis', 'error');
            return;
        }

        try {
            console.log(`✏️ [ADMIN] Updating user ${selectedUser.id}...`);
            console.log(`📝 [ADMIN] editUserForm.role value:`, editUserForm.role);
            console.log(`📋 [ADMIN] Available tenantRoles:`, tenantRoles);
            
            const updateData = {
                name: editUserForm.name,
                email: editUserForm.email,
                role_id: editUserForm.role, // editUserForm.role contient l'UUID du rôle
                is_active: selectedUser.status === 'Active'
            };
            
            console.log(`📤 [ADMIN] Sending update data:`, updateData);
            
            // Update user via API
            await usersAPI.update(selectedUser.id, updateData);
            
            // Update local state for immediate UI update
            const updatedUsers = tenantUsers.map(u => 
                u.id === selectedUser.id 
                    ? { ...u, name: editUserForm.name, email: editUserForm.email, role: editUserForm.role }
                    : u
            );
            
            setTenantUsers(updatedUsers);

            console.log(`✅ [ADMIN] User updated successfully in database`);
            showNotification(`Utilisateur "${editUserForm.name}" mis à jour avec succès! ✏️`, 'success');
            setShowEditUserModal(false);
            setSelectedUser(null);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error updating user:', error);
            showNotification(error.message || 'Erreur lors de la mise à jour de l\'utilisateur', 'error');
        }
    };

    const openResetPassword = (user: TenantUser) => {
        setSelectedUser(user);
        setResetPasswordForm({ newPassword: '123456' }); // Default password
        setShowResetPasswordModal(true);
    };

    const handleResetPassword = async () => {
        if (!selectedUser) return;
        if (!resetPasswordForm.newPassword) {
            showNotification('Le mot de passe ne peut pas être vide', 'error');
            return;
        }

        try {
            console.log(`🔑 [ADMIN] Resetting password for user ${selectedUser.id}...`);
            
            // Update password via API (backend will bcrypt hash it)
            await usersAPI.update(selectedUser.id, {
                password: resetPasswordForm.newPassword
            });
            
            console.log(`✅ [ADMIN] Password reset successfully in database`);
            showNotification(`Mot de passe réinitialisé pour ${selectedUser.name}! 🔑`, 'success');
            setShowResetPasswordModal(false);
            setSelectedUser(null);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error resetting password:', error);
            showNotification(error.message || 'Erreur lors de la réinitialisation du mot de passe', 'error');
        }
    };

    const openEditRole = (role: TenantRole) => {
        setSelectedRole(role);
        setEditRoleForm({
            name: role.name,
            permissions: [...role.permissions]
        });
        setShowEditRoleModal(true);
    };

    const handleEditRole = async () => {
        if (!selectedRole) return;
        if (!editRoleForm.name.trim()) {
            showNotification('Role name is required', 'error');
            return;
        }

        try {
            // Update via API
            const updatedRole = await rolesAPI.update(selectedRole.id, {
                name: editRoleForm.name,
                permissions: editRoleForm.permissions
            });

            const updatedRoles = tenantRoles.map(r => 
                r.id === selectedRole.id 
                    ? { 
                        ...r, 
                        name: updatedRole.name || editRoleForm.name, 
                        permissions: updatedRole.permissions || editRoleForm.permissions 
                    }
                    : r
            );
            setTenantRoles(updatedRoles);
            
            // Update tenantRolesMap
            if (selectedTenant) {
                setTenantRolesMap(prev => ({
                    ...prev,
                    [selectedTenant.id]: updatedRoles
                }));
            }
            
            showNotification(`✅ Rôle "${editRoleForm.name}" modifié avec succès`);
            setShowEditRoleModal(false);
            setSelectedRole(null);
            
            console.log('✅ [ADMIN] Role updated:', editRoleForm.name);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error updating role:', error);
            showNotification(error.message || 'Erreur lors de la modification du rôle', 'error');
        }
    };
    // Removed: localStorage persistence for roles. API-only mode.

    const toggleEditRolePermission = (permissionId: string) => {
        setEditRoleForm(prev => ({
            ...prev,
            permissions: prev.permissions.includes(permissionId)
                ? prev.permissions.filter(p => p !== permissionId)
                : [...prev.permissions, permissionId]
        }));
    };

    const deleteRole = (role: TenantRole) => {
        setRoleToDelete(role);
        setShowDeleteRoleConfirm(true);
    };

    const confirmDeleteRole = async () => {
        if (!roleToDelete) return;
        
        try {
            // Delete via API
            await rolesAPI.delete(roleToDelete.id);
            
            const updatedRoles = tenantRoles.filter(r => r.id !== roleToDelete.id);
            setTenantRoles(updatedRoles);
            
            // Update tenantRolesMap
            if (selectedTenant) {
                setTenantRolesMap(prev => ({
                    ...prev,
                    [selectedTenant.id]: updatedRoles
                }));
            }
            
            showNotification(`✅ Rôle "${roleToDelete.name}" supprimé avec succès`);
            setShowDeleteRoleConfirm(false);
            setRoleToDelete(null);
            
            console.log('✅ [ADMIN] Role deleted:', roleToDelete.name);
        } catch (error: any) {
            console.error('❌ [ADMIN] Error deleting role:', error);
            showNotification(error.message || 'Erreur lors de la suppression du rôle', 'error');
        }
    };
    // Removed: localStorage persistence for roles. API-only mode.

    const deleteLicense = (license: License) => {
        setLicenseToDelete(license);
        setShowDeleteLicenseConfirm(true);
    };

    const confirmDeleteLicense = () => {
        if (!licenseToDelete) return;
        
        setLicenses(licenses.filter(l => l.key !== licenseToDelete.key));
        showNotification(`License "${licenseToDelete.key.substring(0, 20)}..." has been deleted`);
        setShowDeleteLicenseConfirm(false);
        setLicenseToDelete(null);
    };

    const toggleTenantStatus = (id: string) => {
        setCompanies(companies.map(c => c.id === id ? { ...c, active: !c.active } : c));
        const company = companies.find(c => c.id === id);
        showNotification(`Tenant ${company?.active ? 'suspended' : 'activated'}.`);
    };

    // --- RENDERERS ---

    const renderAddTenantModal = () => (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">Add New Tenant</h3>
                    <button onClick={() => setShowAddTenant(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Company Name</label>
                        <input 
                            type="text" 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                            placeholder="e.g. Acme Corp"
                            value={newTenant.name}
                            onChange={e => setNewTenant({...newTenant, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Admin Email</label>
                        <input 
                            type="email" 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                            placeholder="admin@acme.com"
                            value={newTenant.email}
                            onChange={e => setNewTenant({...newTenant, email: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Assign License</label>
                        <select 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white"
                            value={selectedLicenseKey}
                            onChange={e => setSelectedLicenseKey(e.target.value)}
                        >
                            <option value="">No License (Configure later)</option>
                            {licenses.filter(l => l.status === 'AVAILABLE').map(l => (
                                <option key={l.key} value={l.key}>
                                    {l.tier} ({l.durationMonths}mo) - {l.key.substring(0, 16)}...
                                </option>
                            ))}
                        </select>
                        <p className="text-xs text-gray-500 mt-1">Select an existing generated license or leave blank.</p>
                    </div>
                </div>
                <div className="p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex justify-end gap-3">
                    <button 
                        onClick={() => setShowAddTenant(false)}
                        className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleAddTenant}
                        className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm"
                    >
                        Create Tenant
                    </button>
                </div>
            </div>
        </div>
    );

    const renderDeleteConfirmModal = () => {
        if (!tenantToDelete) return null;

        return (
            <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 border-2 border-red-200 dark:border-red-900">
                    {/* Header */}
                    <div className="p-6 border-b border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                                <AlertCircle size={24} className="text-red-600 dark:text-red-400" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-red-900 dark:text-red-100">Delete Tenant</h3>
                                <p className="text-sm text-red-600 dark:text-red-400">This action cannot be undone</p>
                            </div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-4">
                        <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                            <div className="flex items-center gap-3 mb-3">
                                <div className="w-10 h-10 bg-gradient-to-br from-gray-700 to-gray-900 text-white rounded-lg flex items-center justify-center font-bold">
                                    {tenantToDelete.name.charAt(0)}
                                </div>
                                <div>
                                    <p className="font-bold text-gray-900 dark:text-white">{tenantToDelete.name}</p>
                                    <p className="text-xs text-gray-500 font-mono">ID: {tenantToDelete.id}</p>
                                </div>
                            </div>
                            {tenantToDelete.licenseKey && (
                                <div className="text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1">
                                    <Key size={12} /> License: {tenantToDelete.licenseKey.substring(0, 20)}...
                                </div>
                            )}
                        </div>

                        <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                                Are you sure you want to permanently delete this tenant?
                            </p>
                            <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 border border-red-200 dark:border-red-900">
                                <p className="text-sm font-semibold text-red-900 dark:text-red-100 mb-2">This will permanently remove:</p>
                                <ul className="space-y-1 text-sm text-red-700 dark:text-red-300">
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>All tenant configuration and data</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>All users ({tenantToDelete.usersCount} user{tenantToDelete.usersCount !== 1 ? 's' : ''})</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>All invoices, orders, and financial records</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>All inventory and product data</span>
                                    </li>
                                    {tenantToDelete.licenseKey && (
                                        <li className="flex items-start gap-2">
                                            <span className="text-green-500 mt-0.5">✓</span>
                                            <span>License will be released and become available</span>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-900/50">
                        <button 
                            onClick={() => {
                                setShowDeleteConfirm(false);
                                setTenantToDelete(null);
                            }}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={confirmDeleteTenant}
                            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                        >
                            <Trash2 size={16} />
                            Delete Permanently
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderEditTenantModal = () => {
        if (!tenantToEdit) return null;

        return (
            <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md animate-in fade-in zoom-in duration-200">
                    {/* Header */}
                    <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 text-white flex items-center justify-center">
                                <Edit size={18} />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Edit Tenant</h3>
                        </div>
                        <button 
                            onClick={() => setShowEditTenant(false)} 
                            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-4">
                        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 border border-blue-200 dark:border-blue-900">
                            <div className="flex items-start gap-2">
                                <AlertCircle size={16} className="text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                                <p className="text-sm text-blue-700 dark:text-blue-300">
                                    Editing tenant: <span className="font-mono font-bold">{tenantToEdit.id}</span>
                                </p>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                Company Name *
                            </label>
                            <input 
                                type="text" 
                                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                                placeholder="e.g. Acme Corp"
                                value={editTenantForm.name}
                                onChange={e => setEditTenantForm({...editTenantForm, name: e.target.value})}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                Admin Email
                            </label>
                            <input 
                                type="email" 
                                className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-3 bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                                placeholder="admin@acme.com"
                                value={editTenantForm.email}
                                onChange={e => setEditTenantForm({...editTenantForm, email: e.target.value})}
                            />
                        </div>

                        <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-3 border border-gray-200 dark:border-gray-700">
                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div>
                                    <p className="text-gray-500 dark:text-gray-400 text-xs mb-1">License Tier</p>
                                    <p className="font-semibold text-gray-900 dark:text-white">
                                        {tenantToEdit.licenseTier || 'No License'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-gray-500 dark:text-gray-400 text-xs mb-1">Status</p>
                                    <p className={`font-semibold ${tenantToEdit.active ? 'text-green-600' : 'text-red-600'}`}>
                                        {tenantToEdit.active ? 'Active' : 'Suspended'}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-gray-500 dark:text-gray-400 text-xs mb-1">Users</p>
                                    <p className="font-semibold text-gray-900 dark:text-white flex items-center gap-1">
                                        <Users size={14} /> {tenantToEdit.usersCount}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-gray-500 dark:text-gray-400 text-xs mb-1">Expires</p>
                                    <p className="font-semibold text-gray-900 dark:text-white text-xs">
                                        {tenantToEdit.expiresAt || 'N/A'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-900/50">
                        <button 
                            onClick={() => setShowEditTenant(false)}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={handleEditTenant}
                            className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                        >
                            <Save size={16} />
                            Save Changes
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderAddUserModal = () => (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <UserPlus size={18} />
                        Add User
                    </h3>
                    <button onClick={() => setShowUserModal(false)}><X size={18} className="text-gray-500" /></button>
                </div>
                <div className="p-4 space-y-3">
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Full Name *</label>
                        <input 
                            className="w-full border p-2 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white" 
                            placeholder="Full Name"
                            value={newUserForm.name}
                            onChange={e => setNewUserForm({...newUserForm, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Email Address *</label>
                        <input 
                            type="email"
                            className="w-full border p-2 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white" 
                            placeholder="Email Address"
                            value={newUserForm.email}
                            onChange={e => setNewUserForm({...newUserForm, email: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Password * (min. 6 characters)</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                                <Lock size={16} className="text-gray-400" />
                            </div>
                            <input 
                                type="password"
                                className="w-full border p-2 pl-8 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white" 
                                placeholder="Enter password"
                                value={newUserForm.password}
                                onChange={e => setNewUserForm({...newUserForm, password: e.target.value})}
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Role</label>
                        <select 
                            className="w-full border p-2 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white"
                            value={newUserForm.roleId}
                            onChange={e => setNewUserForm({...newUserForm, roleId: e.target.value})}
                        >
                            <option value="">Sélectionnez un rôle...</option>
                            {tenantRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                    </div>
                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded p-2 text-xs text-blue-700 dark:text-blue-300">
                        <strong>Note:</strong> User will use username, email, and password to login.
                    </div>
                </div>
                <div className="p-4 flex justify-end gap-2">
                    <button onClick={() => setShowUserModal(false)} className="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400">Cancel</button>
                    <button onClick={handleAddUser} className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded hover:bg-primary-700">Add User</button>
                </div>
            </div>
        </div>
    );

    const renderEditUserModal = () => (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="font-bold text-gray-900 dark:text-white">Edit User</h3>
                    <button onClick={() => setShowEditUserModal(false)}><X size={18} className="text-gray-500" /></button>
                </div>
                <div className="p-4 space-y-3">
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Full Name</label>
                        <input 
                            className="w-full border border-gray-300 dark:border-gray-600 p-2 rounded bg-gray-50 dark:bg-gray-900 dark:text-white" 
                            placeholder="Full Name"
                            value={editUserForm.name}
                            onChange={e => setEditUserForm({...editUserForm, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Email Address</label>
                        <input 
                            type="email"
                            className="w-full border border-gray-300 dark:border-gray-600 p-2 rounded bg-gray-50 dark:bg-gray-900 dark:text-white" 
                            placeholder="Email Address"
                            value={editUserForm.email}
                            onChange={e => setEditUserForm({...editUserForm, email: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Role</label>
                        <select 
                            className="w-full border border-gray-300 dark:border-gray-600 p-2 rounded bg-gray-50 dark:bg-gray-900 dark:text-white"
                            value={editUserForm.role}
                            onChange={e => setEditUserForm({...editUserForm, role: e.target.value})}
                        >
                            {tenantRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                    </div>
                </div>
                <div className="p-4 flex justify-end gap-2 border-t border-gray-200 dark:border-gray-700">
                    <button 
                        onClick={() => setShowEditUserModal(false)} 
                        className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleEditUser} 
                        className="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg flex items-center gap-2"
                    >
                        <Save size={16} /> Save Changes
                    </button>
                </div>
            </div>
        </div>
    );

    const renderResetPasswordModal = () => (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <Lock size={18} className="text-amber-500" />
                        <h3 className="font-bold text-gray-900 dark:text-white">Reset Password</h3>
                    </div>
                    <button onClick={() => setShowResetPasswordModal(false)}><X size={18} className="text-gray-500" /></button>
                </div>
                <div className="p-6 space-y-4">
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 flex gap-3">
                        <AlertCircle size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-sm text-amber-800 dark:text-amber-300">
                            <p className="font-medium mb-1">User: {selectedUser?.name}</p>
                            <p>The user will be required to change this password on their next login.</p>
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            New Temporary Password
                        </label>
                        <input 
                            type="text"
                            className="w-full border border-gray-300 dark:border-gray-600 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white font-mono text-lg"
                            placeholder="Enter new password"
                            value={resetPasswordForm.newPassword}
                            onChange={e => setResetPasswordForm({...resetPasswordForm, newPassword: e.target.value})}
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                            Default: <span className="font-mono bg-gray-100 dark:bg-gray-800 px-1 py-0.5 rounded">123456</span>
                        </p>
                    </div>
                </div>
                <div className="p-4 flex justify-end gap-2 border-t border-gray-200 dark:border-gray-700">
                    <button 
                        onClick={() => setShowResetPasswordModal(false)} 
                        className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleResetPassword} 
                        className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-2"
                    >
                        <RefreshCw size={16} /> Reset Password
                    </button>
                </div>
            </div>
        </div>
    );

    const renderAddRoleModal = () => (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h3 className="font-bold text-gray-900 dark:text-white">Create New Role</h3>
                    <button onClick={() => setShowRoleModal(false)}><X size={18} className="text-gray-500" /></button>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Role Name</label>
                        <input 
                            className="w-full border p-2 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white" 
                            placeholder="e.g. Sales Manager"
                            value={newRoleForm.name}
                            onChange={e => setNewRoleForm({...newRoleForm, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Permissions</label>
                        <div className="max-h-64 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                            {ACCESS_PERMISSIONS.map(module => (
                                <div key={module.module} className="border-b border-gray-200 dark:border-gray-700 last:border-0">
                                    <div className="bg-gray-50 dark:bg-gray-800 px-3 py-2">
                                        <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">{module.module}</p>
                                    </div>
                                    <div className="p-2 space-y-1">
                                        {module.permissions.flatMap(category => category.actions).map(action => (
                                            <label key={action.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded cursor-pointer">
                                                <input 
                                                    type="checkbox"
                                                    checked={newRoleForm.permissions.includes(action.id)}
                                                    onChange={() => togglePermission(action.id)}
                                                    className="rounded text-primary-600 focus:ring-primary-500"
                                                />
                                                <span className="text-xs text-gray-700 dark:text-gray-300">{action.action}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="p-4 flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700">
                    <button onClick={() => setShowRoleModal(false)} className="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400">Cancel</button>
                    <button onClick={handleAddRole} className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded">Create Role</button>
                </div>
            </div>
        </div>
    );

    const renderEditRoleModal = () => {
        if (!selectedRole) return null;

        return (
            <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg animate-in fade-in zoom-in duration-200">
                    <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 text-white flex items-center justify-center">
                                <Edit size={18} />
                            </div>
                            <h3 className="font-bold text-gray-900 dark:text-white">Edit Role</h3>
                        </div>
                        <button onClick={() => setShowEditRoleModal(false)}>
                            <X size={18} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300" />
                        </button>
                    </div>
                    <div className="p-6 space-y-4">
                        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 border border-blue-200 dark:border-blue-900">
                            <div className="flex items-start gap-2">
                                <AlertCircle size={16} className="text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                                <p className="text-sm text-blue-700 dark:text-blue-300">
                                    Editing role: <span className="font-bold">{selectedRole.name}</span>
                                    <br />
                                    <span className="text-xs">Current permissions: {selectedRole.permissions.length}</span>
                                </p>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Role Name</label>
                            <input 
                                className="w-full border p-2 rounded bg-gray-50 dark:bg-gray-900 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-primary-500" 
                                placeholder="e.g. Sales Manager"
                                value={editRoleForm.name}
                                onChange={e => setEditRoleForm({...editRoleForm, name: e.target.value})}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-2">
                                Permissions ({editRoleForm.permissions.length} selected)
                            </label>
                            <div className="max-h-64 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                                {ACCESS_PERMISSIONS.map(module => (
                                    <div key={module.module} className="border-b border-gray-200 dark:border-gray-700 last:border-0">
                                        <div className="bg-gray-50 dark:bg-gray-800 px-3 py-2">
                                            <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">{module.module}</p>
                                        </div>
                                        <div className="p-2 space-y-1">
                                            {module.permissions.flatMap(category => category.actions).map(action => (
                                                <label key={action.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded cursor-pointer">
                                                    <input 
                                                        type="checkbox"
                                                        checked={editRoleForm.permissions.includes(action.id)}
                                                        onChange={() => toggleEditRolePermission(action.id)}
                                                        className="rounded text-primary-600 focus:ring-primary-500"
                                                    />
                                                    <span className="text-xs text-gray-700 dark:text-gray-300">{action.action}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="p-4 flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
                        <button 
                            onClick={() => setShowEditRoleModal(false)} 
                            className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={handleEditRole} 
                            className="px-4 py-2 text-sm bg-primary-600 hover:bg-primary-700 text-white rounded-lg shadow-sm transition-colors flex items-center gap-2"
                        >
                            <Save size={16} />
                            Save Changes
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderDeleteRoleConfirmModal = () => {
        if (!roleToDelete) return null;

        const usersWithRole = tenantUsers.filter(u => u.role === roleToDelete.name);

        return (
            <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 border-2 border-red-200 dark:border-red-900">
                    {/* Header */}
                    <div className="p-6 border-b border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                                <AlertCircle size={24} className="text-red-600 dark:text-red-400" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-red-900 dark:text-red-100">Delete Role</h3>
                                <p className="text-sm text-red-600 dark:text-red-400">This action cannot be undone</p>
                            </div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-4">
                        <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 text-white flex items-center justify-center">
                                    <Shield size={18} />
                                </div>
                                <div>
                                    <p className="font-bold text-gray-900 dark:text-white">{roleToDelete.name}</p>
                                    <p className="text-xs text-gray-500">{roleToDelete.permissions.length} permissions</p>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                                Are you sure you want to delete this role?
                            </p>
                            
                            {usersWithRole.length > 0 && (
                                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 border border-amber-200 dark:border-amber-900">
                                    <div className="flex items-start gap-2">
                                        <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                                        <div className="text-sm text-amber-700 dark:text-amber-300">
                                            <p className="font-semibold mb-1">Warning: Users assigned to this role</p>
                                            <p className="text-xs">{usersWithRole.length} user{usersWithRole.length !== 1 ? 's are' : ' is'} currently using this role:</p>
                                            <ul className="mt-1 space-y-0.5 text-xs">
                                                {usersWithRole.slice(0, 3).map(user => (
                                                    <li key={user.id}>• {user.name}</li>
                                                ))}
                                                {usersWithRole.length > 3 && (
                                                    <li>• and {usersWithRole.length - 3} more...</li>
                                                )}
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 border border-red-200 dark:border-red-900">
                                <p className="text-sm font-semibold text-red-900 dark:text-red-100 mb-2">This will:</p>
                                <ul className="space-y-1 text-sm text-red-700 dark:text-red-300">
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>Permanently remove this role</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>Remove all {roleToDelete.permissions.length} assigned permissions</span>
                                    </li>
                                    {usersWithRole.length > 0 && (
                                        <li className="flex items-start gap-2">
                                            <span className="text-red-500 mt-0.5">•</span>
                                            <span>Affect {usersWithRole.length} user{usersWithRole.length !== 1 ? 's' : ''} (reassignment needed)</span>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-900/50">
                        <button 
                            onClick={() => {
                                setShowDeleteRoleConfirm(false);
                                setRoleToDelete(null);
                            }}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={confirmDeleteRole}
                            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                        >
                            <Trash2 size={16} />
                            Delete Role
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderDeleteLicenseConfirmModal = () => {
        if (!licenseToDelete) return null;

        const assignedTenant = companies.find(c => c.licenseKey === licenseToDelete.key);

        return (
            <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 border-2 border-red-200 dark:border-red-900">
                    {/* Header */}
                    <div className="p-6 border-b border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                                <AlertCircle size={24} className="text-red-600 dark:text-red-400" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-red-900 dark:text-red-100">Delete License</h3>
                                <p className="text-sm text-red-600 dark:text-red-400">This action cannot be undone</p>
                            </div>
                        </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-4">
                        <div className="bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                                    <Key size={18} />
                                </div>
                                <div className="flex-1 overflow-hidden">
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${
                                            licenseToDelete.tier === 'ENTERPRISE' ? 'bg-purple-100 text-purple-700' :
                                            licenseToDelete.tier === 'PRO' ? 'bg-blue-100 text-blue-700' :
                                            licenseToDelete.tier === 'BASIC' ? 'bg-green-100 text-green-700' :
                                            'bg-gray-200 text-gray-700'
                                        }`}>
                                            {licenseToDelete.tier}
                                        </span>
                                        <span className="text-xs text-gray-500">{licenseToDelete.durationMonths} month{licenseToDelete.durationMonths !== 1 ? 's' : ''}</span>
                                    </div>
                                    <p className="font-mono text-xs text-gray-600 dark:text-gray-400 break-all">
                                        {licenseToDelete.key}
                                    </p>
                                    <div className="mt-2 text-xs text-gray-500">
                                        Generated: {licenseToDelete.generatedAt}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {licenseToDelete.status === 'ASSIGNED' && assignedTenant && (
                            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 border border-amber-200 dark:border-amber-900">
                                <div className="flex items-start gap-2">
                                    <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                                    <div className="text-sm text-amber-700 dark:text-amber-300">
                                        <p className="font-semibold mb-1">Warning: License currently assigned</p>
                                        <p className="text-xs">
                                            This license is assigned to: <span className="font-bold">{assignedTenant.name}</span>
                                        </p>
                                        <p className="text-xs mt-1">
                                            Deleting this license will revoke access for this tenant.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                                Are you sure you want to permanently delete this license?
                            </p>
                            <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-3 border border-red-200 dark:border-red-900">
                                <p className="text-sm font-semibold text-red-900 dark:text-red-100 mb-2">This will:</p>
                                <ul className="space-y-1 text-sm text-red-700 dark:text-red-300">
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>Permanently remove this license from the pool</span>
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>Remove the license key: {licenseToDelete.key.substring(0, 20)}...</span>
                                    </li>
                                    {licenseToDelete.status === 'ASSIGNED' && assignedTenant && (
                                        <li className="flex items-start gap-2">
                                            <span className="text-red-500 mt-0.5">•</span>
                                            <span>Revoke access for {assignedTenant.name} immediately</span>
                                        </li>
                                    )}
                                    <li className="flex items-start gap-2">
                                        <span className="text-red-500 mt-0.5">•</span>
                                        <span>This license cannot be recovered after deletion</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3 bg-gray-50 dark:bg-gray-900/50">
                        <button 
                            onClick={() => {
                                setShowDeleteLicenseConfirm(false);
                                setLicenseToDelete(null);
                            }}
                            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={confirmDeleteLicense}
                            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm transition-colors flex items-center gap-2"
                        >
                            <Trash2 size={16} />
                            Delete License
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderTenantConfigModal = () => {
        if (!selectedTenant) return null;

        return (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                    
                    {/* Header */}
                    <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 bg-gradient-to-br from-primary-500 to-indigo-600 text-white rounded-xl flex items-center justify-center font-bold text-2xl shadow-lg">
                                {selectedTenant.name.charAt(0)}
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-gray-900 dark:text-white">{selectedTenant.name}</h3>
                                <div className="flex items-center gap-3 text-sm text-gray-500 mt-1">
                                    {selectedTenant.licenseTier ? (
                                        <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                                            selectedTenant.licenseTier === LicenseTier.TRIAL 
                                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' 
                                            : 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                                        }`}>
                                            {selectedTenant.licenseTier}
                                        </span>
                                    ) : (
                                        <span className="bg-red-100 dark:bg-red-900/30 px-2 py-0.5 rounded text-xs font-mono font-bold text-red-600 dark:text-red-400">
                                            NO LICENSE
                                        </span>
                                    )}
                                    <span className="flex items-center gap-1">
                                        {selectedTenant.active ? <div className="w-2 h-2 rounded-full bg-emerald-500"/> : <div className="w-2 h-2 rounded-full bg-red-500"/>}
                                        {selectedTenant.active ? 'Active' : 'Suspended'}
                                    </span>
                                    {selectedTenant.expiresAt && (
                                        <>
                                            <span>•</span>
                                            <span>Exp: {selectedTenant.expiresAt}</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                        <button onClick={() => setSelectedTenant(null)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors">
                            <X size={24} />
                        </button>
                    </div>

                    {/* Tabs */}
                    <div className="flex border-b border-gray-200 dark:border-gray-700 px-6 bg-white dark:bg-gray-800">
                        <button 
                            onClick={() => setConfigTab('USERS')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${configTab === 'USERS' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
                        >
                            Users ({tenantUsers.length})
                        </button>
                        <button 
                            onClick={() => setConfigTab('ROLES')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${configTab === 'ROLES' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
                        >
                            Roles & Permissions
                        </button>
                        <button 
                            onClick={() => setConfigTab('ACCESS')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${configTab === 'ACCESS' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
                        >
                            App Access
                        </button>
                        <button 
                            onClick={() => setConfigTab('LICENSE')}
                            className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${configTab === 'LICENSE' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
                        >
                            License
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-8 bg-gray-50 dark:bg-gray-900/30">
                        {configTab === 'USERS' && (
                            <div className="space-y-4 max-w-4xl mx-auto">
                                <div className="flex justify-between items-center mb-6">
                                    <div>
                                        <h4 className="text-lg font-bold text-gray-900 dark:text-white">User Management</h4>
                                        <p className="text-sm text-gray-500">Manage user access for this tenant.</p>
                                    </div>
                                    <button 
                                        onClick={() => setShowUserModal(true)}
                                        className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 shadow-sm transition-all hover:scale-105"
                                    >
                                        <UserPlus size={16} /> Add User
                                    </button>
                                </div>
                                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-gray-50 dark:bg-gray-700/50 text-gray-500 border-b border-gray-200 dark:border-gray-700">
                                            <tr>
                                                <th className="px-6 py-4 font-semibold">Name</th>
                                                <th className="px-6 py-4 font-semibold">Email</th>
                                                <th className="px-6 py-4 font-semibold">Role</th>
                                                <th className="px-6 py-4 font-semibold">Status</th>
                                                <th className="px-6 py-4 text-right font-semibold">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                            {tenantUsers.map(user => (
                                                <tr key={user.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors">
                                                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300">
                                                            {user.name.charAt(0)}
                                                        </div>
                                                        {user.name}
                                                    </td>
                                                    <td className="px-6 py-4 text-gray-500">{user.email}</td>
                                                    <td className="px-6 py-4">
                                                        <span className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-2 py-1 rounded text-xs font-medium border border-gray-200 dark:border-gray-600">
                                                            {user.role}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 w-fit ${user.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                                                            {user.status === 'Active' ? <Check size={10}/> : <X size={10}/>} {user.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button 
                                                                onClick={() => openEditUser(user)}
                                                                className="text-gray-400 hover:text-blue-500 transition-colors"
                                                                title="Edit User"
                                                            >
                                                                <Edit size={16} />
                                                            </button>
                                                            <button 
                                                                onClick={() => openResetPassword(user)}
                                                                className="text-gray-400 hover:text-amber-500 transition-colors"
                                                                title="Reset Password"
                                                            >
                                                                <Lock size={16} />
                                                            </button>
                                                            <button 
                                                                onClick={() => deleteUser(user.id)}
                                                                className="text-gray-400 hover:text-red-500 transition-colors"
                                                                title="Delete User"
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {configTab === 'ROLES' && (
                            <div className="space-y-6 max-w-4xl mx-auto">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <h4 className="text-lg font-bold text-gray-900 dark:text-white">Role-Based Access Control</h4>
                                        <p className="text-sm text-gray-500">Define custom roles and assign permissions.</p>
                                    </div>
                                    <button 
                                        onClick={() => setShowRoleModal(true)}
                                        className="flex items-center gap-2 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
                                    >
                                        <Plus size={16} /> Create Role
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {tenantRoles.map(role => {
                                        // Group permissions by module
                                        const permissionsByModule = ACCESS_PERMISSIONS.map(module => ({
                                            module: module.module,
                                            count: module.permissions
                                                .flatMap(cat => cat.actions)
                                                .filter(action => role.permissions.includes(action.id))
                                                .length,
                                            total: module.permissions.flatMap(cat => cat.actions).length
                                        })).filter(m => m.count > 0);
                                        
                                        return (
                                            <div key={role.id} className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-indigo-600 text-white flex items-center justify-center">
                                                            <Shield size={18} />
                                                        </div>
                                                        <div>
                                                            <h5 className="font-bold text-gray-900 dark:text-white">{role.name}</h5>
                                                            <p className="text-xs text-gray-500">{role.permissions.length} permissions</p>
                                                        </div>
                                                    </div>
                                                    {role.name !== 'Admin' && (
                                                        <div className="flex items-center gap-2">
                                                            <button 
                                                                onClick={() => openEditRole(role)} 
                                                                className="text-gray-400 hover:text-blue-500 transition-colors"
                                                                title="Edit Role"
                                                            >
                                                                <Edit size={16} />
                                                            </button>
                                                            <button 
                                                                onClick={() => deleteRole(role)} 
                                                                className="text-gray-400 hover:text-red-500 transition-colors"
                                                                title="Delete Role"
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                
                                                {/* Module breakdown */}
                                                <div className="space-y-2">
                                                    {permissionsByModule.map(module => (
                                                        <div key={module.module} className="flex items-center justify-between text-xs">
                                                            <span className="text-gray-600 dark:text-gray-400">{module.module}</span>
                                                            <div className="flex items-center gap-2">
                                                                <div className="h-1.5 w-24 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                                                    <div 
                                                                        className="h-full bg-primary-600 rounded-full transition-all"
                                                                        style={{ width: `${(module.count / module.total) * 100}%` }}
                                                                    />
                                                                </div>
                                                                <span className="text-gray-500 dark:text-gray-400 font-mono">
                                                                    {module.count}/{module.total}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                    {permissionsByModule.length === 0 && (
                                                        <p className="text-xs text-gray-400 italic">No permissions assigned</p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {configTab === 'ACCESS' && (
                            <div className="space-y-6">
                                <div className="max-w-4xl mx-auto">
                                    <h4 className="text-lg font-bold text-gray-900 dark:text-white">Access Management</h4>
                                    <p className="text-sm text-gray-500">Manage role-based permissions for all modules and features.</p>
                                </div>

                                {/* Permissions by Module */}
                                <div className="space-y-4">
                                    {ACCESS_PERMISSIONS.map((module) => (
                                        <div key={module.module} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                                            {/* Module Header */}
                                            <div className="bg-gradient-to-r from-primary-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-lg bg-primary-600 text-white flex items-center justify-center">
                                                        {module.icon === 'LayoutDashboard' && <LayoutDashboard size={20} />}
                                                        {module.icon === 'Users' && <Users size={20} />}
                                                        {module.icon === 'FileText' && <FileText size={20} />}
                                                        {module.icon === 'Truck' && <Truck size={20} />}
                                                        {module.icon === 'CreditCard' && <CreditCard size={20} />}
                                                        {module.icon === 'Package' && <Package size={20} />}
                                                        {module.icon === 'Wallet' && <Wallet size={20} />}
                                                        {module.icon === 'Key' && <Key size={20} />}
                                                        {module.icon === 'Settings' && <Settings size={20} />}
                                                        {module.icon === 'ShieldCheck' && <ShieldCheck size={20} />}
                                                    </div>
                                                    <div>
                                                        <h5 className="text-lg font-bold text-gray-900 dark:text-white">{module.module}</h5>
                                                        <p className="text-xs text-gray-500">{module.permissions.reduce((sum, cat) => sum + cat.actions.length, 0)} permissions available</p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Permission Categories */}
                                            <div className="p-6 space-y-6">
                                                {module.permissions.map((category) => (
                                                    <div key={category.category}>
                                                        <h6 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                                                            <div className="w-1.5 h-1.5 rounded-full bg-primary-600"></div>
                                                            {category.category}
                                                        </h6>
                                                        
                                                        <div className="space-y-2">
                                                            {category.actions.map((action) => (
                                                                <div 
                                                                    key={action.id} 
                                                                    className="flex items-start justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-colors border border-transparent hover:border-gray-200 dark:hover:border-gray-700"
                                                                >
                                                                    <div className="flex-1">
                                                                        <div className="flex items-center gap-2">
                                                                            <code className="text-xs font-mono bg-gray-100 dark:bg-gray-900 px-2 py-0.5 rounded text-primary-600 dark:text-primary-400">
                                                                                {action.id}
                                                                            </code>
                                                                        </div>
                                                                        <p className="text-sm font-medium text-gray-900 dark:text-white mt-1">{action.action}</p>
                                                                        <p className="text-xs text-gray-500 mt-0.5">{action.description}</p>
                                                                    </div>
                                                                    
                                                                    {/* Role checkboxes */}
                                                                    <div className="flex gap-3 ml-4">
                                                                        {tenantRoles.map((role) => (
                                                                            <label 
                                                                                key={role.id}
                                                                                className="flex flex-col items-center gap-1 cursor-pointer group"
                                                                                title={`Allow ${role.name}`}
                                                                            >
                                                                                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 group-hover:text-primary-600 dark:group-hover:text-primary-400">
                                                                                    {role.name}
                                                                                </span>
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={role.permissions.includes(action.id)}
                                                                                    onChange={(e) => {
                                                                                        const updatedRoles = tenantRoles.map(r => {
                                                                                            if (r.id === role.id) {
                                                                                                const newPermissions = e.target.checked
                                                                                                    ? [...r.permissions, action.id]
                                                                                                    : r.permissions.filter(p => p !== action.id);
                                                                                                return { ...r, permissions: newPermissions };
                                                                                            }
                                                                                            return r;
                                                                                        });
                                                                                        setTenantRoles(updatedRoles);
                                                                                    }}
                                                                                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700"
                                                                                />
                                                                            </label>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Quick Actions */}
                                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-800 dark:to-gray-900 rounded-xl p-6 border border-blue-200 dark:border-gray-700">
                                    <div className="flex items-start gap-4">
                                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
                                            <Shield size={20} />
                                        </div>
                                        <div className="flex-1">
                                            <h5 className="font-bold text-gray-900 dark:text-white mb-2">Permission Management Tips</h5>
                                            <ul className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                                                <li>• Check/uncheck boxes to assign permissions to each role</li>
                                                <li>• Permissions are automatically saved when changed</li>
                                                <li>• Users inherit permissions from their assigned role</li>
                                                <li>• Admin role typically has full access to all features</li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {configTab === 'LICENSE' && (
                            <div className="space-y-6 max-w-4xl mx-auto">
                                <div>
                                    <h4 className="text-lg font-bold text-gray-900 dark:text-white">Subscription & License</h4>
                                    <p className="text-sm text-gray-500">Manage the active license key for this tenant.</p>
                                </div>
                                
                                {selectedTenant.licenseKey ? (
                                    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-emerald-200 dark:border-emerald-900/30 shadow-sm">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="flex items-center gap-2">
                                                <CheckCircle size={20} className="text-emerald-500" />
                                                <h5 className="font-bold text-gray-900 dark:text-white">Active License</h5>
                                            </div>
                                            <button 
                                                onClick={() => handleUnlinkLicense(selectedTenant.id)}
                                                className="text-sm text-red-600 hover:text-red-700 font-medium hover:underline"
                                            >
                                                Revoke License
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-6 text-sm">
                                            <div>
                                                <span className="text-gray-500 block mb-1">License Key</span>
                                                <code className="bg-gray-100 dark:bg-gray-900 px-2 py-1 rounded text-gray-700 dark:text-gray-300 font-mono select-all">
                                                    {selectedTenant.licenseKey}
                                                </code>
                                            </div>
                                            <div>
                                                <span className="text-gray-500 block mb-1">Tier</span>
                                                <span className="font-medium text-gray-900 dark:text-white">{selectedTenant.licenseTier}</span>
                                            </div>
                                            <div>
                                                <span className="text-gray-500 block mb-1">Expiration</span>
                                                <span className="font-medium text-gray-900 dark:text-white">{selectedTenant.expiresAt}</span>
                                            </div>
                                            <div>
                                                <span className="text-gray-500 block mb-1">Status</span>
                                                <span className="text-emerald-600 font-medium">Valid & Active</span>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm text-center py-12">
                                        <div className="w-16 h-16 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                                            <Key size={32} />
                                        </div>
                                        <h5 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No License Assigned</h5>
                                        <p className="text-gray-500 text-sm mb-6">Assign a generated license key to activate this tenant.</p>
                                        
                                        <div className="max-w-md mx-auto">
                                            <label className="block text-left text-xs font-bold text-gray-500 uppercase mb-2">Select Available License</label>
                                            <div className="flex gap-2">
                                                <select 
                                                    className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-gray-50 dark:bg-gray-900 dark:text-white text-sm"
                                                    onChange={(e) => {
                                                        if(e.target.value) handleAssignLicense(selectedTenant.id, e.target.value);
                                                    }}
                                                    value=""
                                                >
                                                    <option value="">-- Choose a key --</option>
                                                    {licenses.filter(l => l.status === 'AVAILABLE').map(l => (
                                                        <option key={l.key} value={l.key}>
                                                            {l.tier} - {l.durationMonths}mo - {l.key.substring(0, 10)}...
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="p-6 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex justify-between items-center">
                        <button 
                            onClick={() => toggleTenantStatus(selectedTenant.id)}
                            className={`text-sm font-medium ${selectedTenant.active ? 'text-red-600 hover:text-red-700' : 'text-emerald-600 hover:text-emerald-700'}`}
                        >
                            {selectedTenant.active ? 'Suspend Tenant Access' : 'Reactivate Tenant'}
                        </button>
                        <div className="flex gap-3">
                            <button 
                                onClick={() => setSelectedTenant(null)}
                                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium"
                            >
                                Close
                            </button>
                            <button 
                                onClick={handleSaveTenantConfig}
                                disabled={isSavingConfig}
                                className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg shadow-sm text-sm font-medium flex items-center gap-2 disabled:opacity-70"
                            >
                                {isSavingConfig ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                Save Changes
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-8">
            {/* Toast Notification */}
            {showToast && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full shadow-lg flex items-center gap-2 animate-in slide-in-from-top-4 fade-in transition-all ${
                    showToast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}>
                    {showToast.type === 'success' ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
                    <span className="font-medium">{showToast.message}</span>
                </div>
            )}

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('admin.title')}</h1>
                    <p className="text-sm text-gray-500">{t('admin.subtitle', 'Manage tenants, licenses, and global system configuration')}</p>
                </div>
            </div>

            {/* --- LICENSE GENERATOR --- */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                    <Key className="text-primary-600" size={20} /> License Generator
                </h3>
                <div className="flex flex-col md:flex-row items-end gap-4 bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                    <div className="flex-1 w-full">
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">License Tier</label>
                        <select 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-800 dark:text-white"
                            value={genLicenseForm.tier}
                            onChange={(e) => setGenLicenseForm({...genLicenseForm, tier: e.target.value as LicenseTier})}
                        >
                            <option value={LicenseTier.TRIAL}>Trial (Demo)</option>
                            <option value={LicenseTier.BASIC}>Basic Plan</option>
                            <option value={LicenseTier.PRO}>Pro Plan</option>
                            <option value={LicenseTier.ENTERPRISE}>Enterprise</option>
                        </select>
                    </div>
                    <div className="w-full md:w-40">
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Duration (Months)</label>
                        <input 
                            type="number" 
                            className="w-full border border-gray-300 dark:border-gray-600 rounded-lg p-2.5 bg-white dark:bg-gray-800 dark:text-white"
                            value={genLicenseForm.durationMonths}
                            onChange={(e) => setGenLicenseForm({...genLicenseForm, durationMonths: parseInt(e.target.value) || 1})}
                            min="1"
                        />
                    </div>
                    <button 
                        onClick={handleGenerateLicense}
                        className="w-full md:w-auto px-6 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-medium rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                    >
                        <RefreshCw size={18} /> Generate Key
                    </button>
                </div>

                {/* License Pool */}
                <div className="mt-6">
                    <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300">Available License Pool</h4>
                        <span className="text-xs bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded text-gray-600 dark:text-gray-400">
                            {licenses.filter(l => l.status === 'AVAILABLE').length} Available
                        </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {licenses.filter(l => l.status === 'AVAILABLE').map((license) => (
                            <div key={license.key} className="p-3 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50/50 dark:bg-gray-800/50 hover:bg-white dark:hover:bg-gray-800 transition-colors group">
                                <div className="flex justify-between items-center gap-2">
                                    <div className="overflow-hidden flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                                license.tier === 'ENTERPRISE' ? 'bg-purple-100 text-purple-700' :
                                                license.tier === 'PRO' ? 'bg-blue-100 text-blue-700' :
                                                'bg-gray-200 text-gray-700'
                                            }`}>
                                                {license.tier}
                                            </span>
                                            <span className="text-xs text-gray-500">{license.durationMonths}mo</span>
                                        </div>
                                        <div className="font-mono text-xs text-gray-600 dark:text-gray-400 mt-1 truncate">
                                            {license.key}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button 
                                            onClick={() => {
                                                navigator.clipboard.writeText(license.key);
                                                showNotification('Copied to clipboard');
                                            }}
                                            className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded transition-colors"
                                            title="Copy to clipboard"
                                        >
                                            <Copy size={14} />
                                        </button>
                                        <button 
                                            onClick={() => deleteLicense(license)}
                                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                                            title="Delete license"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                        {licenses.filter(l => l.status === 'AVAILABLE').length === 0 && (
                            <div className="col-span-full text-center py-4 text-sm text-gray-400 italic">
                                No available licenses. Generate one above.
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* --- TENANTS LIST --- */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
                <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex flex-col md:flex-row justify-between items-center gap-4">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <Building2 className="text-primary-600" size={20} /> Active Tenants
                    </h3>
                    <div className="flex w-full md:w-auto gap-3">
                        <div className="relative flex-1 md:w-64">
                            <input 
                                type="text" 
                                placeholder="Search tenants..." 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                            <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                        </div>
                        <button 
                            onClick={() => setShowAddTenant(true)}
                            className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center gap-2 whitespace-nowrap"
                        >
                            <Plus size={16} /> New Tenant
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50 dark:bg-gray-700/50 text-xs uppercase font-semibold text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                            <tr>
                                <th className="px-6 py-4">Company Name</th>
                                <th className="px-6 py-4">License Plan</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4">Users</th>
                                <th className="px-6 py-4">Expires</th>
                                <th className="px-6 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {filteredCompanies.map((company) => (
                                <tr key={company.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition-colors group">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 bg-gradient-to-br from-gray-700 to-gray-900 text-white rounded-lg flex items-center justify-center font-bold text-xs">
                                                {company.name.charAt(0)}
                                            </div>
                                            <div>
                                                <div className="font-medium text-gray-900 dark:text-white">{company.name}</div>
                                                {company.email && (
                                                    <div className="text-[10px] text-gray-500 dark:text-gray-400">{company.email}</div>
                                                )}
                                                <div className="text-[10px] text-gray-400 font-mono">ID: {company.id}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        {company.licenseTier ? (
                                            <div className="flex items-center gap-1.5">
                                                <span className={`px-2 py-1 rounded text-xs font-bold ${
                                                    company.licenseTier === LicenseTier.ENTERPRISE ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' :
                                                    company.licenseTier === LicenseTier.PRO ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :
                                                    'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                                                }`}>
                                                    {company.licenseTier}
                                                </span>
                                                {company.licenseKey && !licenses.find(l => l.key === company.licenseKey) && (
                                                    <span 
                                                        className="text-amber-500 dark:text-amber-400" 
                                                        title="License not found in pool - will be revoked"
                                                    >
                                                        <AlertCircle size={14} />
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="text-xs text-red-500 dark:text-red-400 font-medium flex items-center gap-1">
                                                <AlertCircle size={12} /> No License
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${company.active ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                            <span className={`text-sm ${company.active ? 'text-gray-700 dark:text-gray-300' : 'text-red-600 dark:text-red-400'}`}>
                                                {company.active ? 'Active' : 'Suspended'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400">
                                            <Users size={14} /> {company.usersCount}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-500">
                                        {company.expiresAt ? (
                                            <div className="flex items-center gap-1">
                                                <Clock size={14} /> {company.expiresAt}
                                            </div>
                                        ) : '-'}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button 
                                                onClick={() => openEditTenant(company)}
                                                className="px-3 py-1.5 bg-white dark:bg-gray-700 border border-blue-200 dark:border-blue-800 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 shadow-sm transition-all"
                                                title="Edit Tenant"
                                            >
                                                <Edit size={14} className="inline mr-1" /> Edit
                                            </button>
                                            <button 
                                                onClick={() => openConfig(company)}
                                                className="px-3 py-1.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-600 shadow-sm transition-all"
                                                title="Configure Tenant"
                                            >
                                                <Settings size={14} className="inline mr-1" /> Configure
                                            </button>
                                            <button 
                                                onClick={() => deleteTenant(company.id)}
                                                className="px-3 py-1.5 bg-white dark:bg-gray-700 border border-red-200 dark:border-red-800 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 shadow-sm transition-all"
                                                title="Delete Tenant"
                                            >
                                                <Trash2 size={14} className="inline mr-1" /> Delete
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredCompanies.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                                        No tenants found matching your search.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modals */}
            {showAddTenant && renderAddTenantModal()}
            {showEditTenant && renderEditTenantModal()}
            {showDeleteConfirm && renderDeleteConfirmModal()}
            {selectedTenant && renderTenantConfigModal()}
            {showUserModal && renderAddUserModal()}
            {showEditUserModal && renderEditUserModal()}
            {showResetPasswordModal && renderResetPasswordModal()}
            {showRoleModal && renderAddRoleModal()}
            {showEditRoleModal && renderEditRoleModal()}
            {showDeleteRoleConfirm && renderDeleteRoleConfirmModal()}
            {showDeleteLicenseConfirm && renderDeleteLicenseConfirmModal()}
        </div>
    );
};
