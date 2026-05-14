/**
 * API Service - Centralized API client with JWT authentication
 * Base URL: http://localhost:5001/api/v1
 */

import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api/v1';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 seconds
});

// Token management
const TOKEN_KEY = 'lumina_auth_token';
const USER_KEY = 'lumina_user';

export const tokenManager = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  remove: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
  getUser: () => {
    const user = localStorage.getItem(USER_KEY);
    return user ? JSON.parse(user) : null;
  },
  setUser: (user) => localStorage.setItem(USER_KEY, JSON.stringify(user)),
  saveUser: (user) => localStorage.setItem(USER_KEY, JSON.stringify(user)), // Alias for setUser
};

// Request interceptor - Add JWT token to all requests
api.interceptors.request.use(
  (config) => {
    const token = tokenManager.get();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - Handle errors globally
api.interceptors.response.use(
  (response) => response.data, // Return only data
  (error) => {
    if (error.response) {
      const { status, data, config } = error.response;

      // Handle 401 Unauthorized - Token expired or invalid
      // BUT skip for login/register endpoints — let the caller handle auth errors
      const isAuthRoute = config?.url?.includes('/auth/login') || config?.url?.includes('/auth/register');
      if (status === 401 && !isAuthRoute) {
        tokenManager.remove();
        window.location.hash = '#/login'; // Use hash routing instead of direct path
        return Promise.reject(new Error('Session expirée. Veuillez vous reconnecter.'));
      }

      // Handle 403 Forbidden
      if (status === 403) {
        return Promise.reject(new Error(data.message || 'Accès refusé.'));
      }

      // Handle 404 Not Found
      if (status === 404) {
        return Promise.reject(new Error(data.message || 'Ressource non trouvée.'));
      }

      // Handle validation errors (400)
      if (status === 400 && data.errors) {
        const errorMessages = data.errors.map((err) => err.message).join(', ');
        return Promise.reject(new Error(errorMessages));
      }

      // Handle other errors
      return Promise.reject(new Error(data.message || 'Une erreur est survenue.'));
    }

    // Network error
    if (error.request) {
      return Promise.reject(new Error('Erreur de connexion au serveur.'));
    }

    return Promise.reject(error);
  }
);

// ============================================
// AUTHENTICATION API
// ============================================
export const authAPI = {
  /**
   * Register a new user
   */
  register: async (userData) => {
    const response = await api.post('/auth/register', userData);
    if (response.success && response.data?.token) {
      tokenManager.set(response.data.token);
      tokenManager.setUser(response.data.user);
    }
    return response;
  },

  /**
   * Login user
   * @param {string} email - User email
   * @param {string} password - User password
   * @param {string} [tenantName] - Optional tenant name for validation
   * @param {string} [username] - Optional username for validation
   */
  login: async (email, password, tenantName, username) => {
    const payload = { email, password };
    
    // Add optional fields if provided
    if (tenantName) payload.tenantName = tenantName;
    if (username) payload.username = username;
    
    const response = await api.post('/auth/login', payload);
    if (response.success && response.data?.token) {
      tokenManager.set(response.data.token);
      tokenManager.setUser(response.data.user);
    }
    return response;
  },

  /**
   * Get current authenticated user
   */
  me: async () => {
    const response = await api.get('/auth/me');
    if (response.success && response.data?.user) {
      tokenManager.setUser(response.data.user);
    }
    return response;
  },

  /**
   * Logout user
   */
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      tokenManager.remove();
    }
  },

  /**
   * Request a password reset code via email
   */
  forgotPassword: async (email) => {
    return api.post('/auth/forgot-password', { email });
  },

  /**
   * Reset password using the code received by email
   */
  resetPassword: async (email, code, newPassword) => {
    return api.post('/auth/reset-password', { email, code, newPassword });
  },
};

// ============================================
// INVOICES API
// ============================================
export const invoicesAPI = {
  /**
   * List all invoices with optional filters
   */
  list: async (params = {}) => {
    const response = await api.get('/invoices', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get invoice by ID with items
   */
  getById: async (id) => {
    const response = await api.get(`/invoices/${id}`);
    return response.data;
  },

  /**
   * Create new invoice
   */
  create: async (invoiceData) => {
    const response = await api.post('/invoices', invoiceData);
    return response.data;
  },

  /**
   * Update invoice
   */
  update: async (id, invoiceData) => {
    const response = await api.put(`/invoices/${id}`, invoiceData);
    return response.data;
  },

  /**
   * Delete invoice
   */
  delete: async (id) => {
    const response = await api.delete(`/invoices/${id}`);
    return response;
  },

  /**
   * Void (annulation) an unpaid / non-DGI invoice.
   * @param {string} id - invoice id
   * @param {string} reason - cancellation reason (required, min 3 chars)
   */
  void: async (id, reason) => {
    const response = await api.post(`/invoices/${id}/void`, { reason });
    return response.data;
  },

  /**
   * Create a credit note (avoir) for a paid or DGI-declared invoice.
   * @param {string} id - original invoice id
   * @param {string} reason - reason for the credit note (required, min 3 chars)
   * @param {Array}  [items] - optional partial items override (defaults to full mirror)
   */
  createCreditNote: async (id, reason, items) => {
    const body = { reason };
    if (Array.isArray(items) && items.length > 0) body.items = items;
    const response = await api.post(`/invoices/${id}/credit-note`, body);
    return response.data;
  },

  /**
   * Create a debit note (note de débit) that corrects an invoice.
   * @param {string} id - original invoice id
   * @param {string} reason - reason for the debit note (required, min 3 chars)
   * @param {Array}  items - corrected items (required, at least one)
   * @param {object} [opts] - optional { date, dueDate, notes }
   */
  createDebitNote: async (id, reason, items, opts = {}) => {
    const body = { reason, items, ...opts };
    const response = await api.post(`/invoices/${id}/debit-note`, body);
    return response.data;
  },

  /**
   * Get the full correction trail for an invoice (original + credit note + debit note).
   */
  getRelated: async (id) => {
    const response = await api.get(`/invoices/${id}/related`);
    return response.data?.data || response.data;
  },
};

// ============================================
// PARTNERS API
// ============================================
export const partnersAPI = {
  /**
   * List all partners with optional type filter
   */
  list: async (params = {}) => {
    const response = await api.get('/partners', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get partner by ID
   */
  getById: async (id) => {
    const response = await api.get(`/partners/${id}`);
    return response.data;
  },

  /**
   * Create new partner
   */
  create: async (partnerData) => {
    const response = await api.post('/partners', partnerData);
    return response.data;
  },

  /**
   * Update partner
   */
  update: async (id, partnerData) => {
    const response = await api.put(`/partners/${id}`, partnerData);
    return response.data;
  },

  /**
   * Delete partner
   */
  delete: async (id) => {
    const response = await api.delete(`/partners/${id}`);
    return response;
  },
};

// ============================================
// PRODUCTS API
// ============================================
export const productsAPI = {
  /**
   * List all products
   */
  list: async (params = {}) => {
    const response = await api.get('/products', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get product by ID
   */
  getById: async (id) => {
    const response = await api.get(`/products/${id}`);
    return response.data;
  },

  /**
   * Create new product
   */
  create: async (productData) => {
    const response = await api.post('/products', productData);
    return response.data;
  },

  /**
   * Update product
   */
  update: async (id, productData) => {
    const response = await api.put(`/products/${id}`, productData);
    return response.data;
  },

  /**
   * Delete product
   */
  delete: async (id) => {
    const response = await api.delete(`/products/${id}`);
    return response;
  },
};

// ============================================
// INVENTORY MOVEMENTS API
// ============================================
export const inventoryMovementsAPI = {
  /**
   * List all inventory movements with optional filters
   */
  list: async (params = {}) => {
    const response = await api.get('/inventory-movements', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get statistics for all products
   */
  getAllStats: async () => {
    const response = await api.get('/inventory-movements/stats');
    return response.data?.data || response.data || [];
  },

  /**
   * Get statistics for specific product
   */
  getProductStats: async (productId) => {
    const response = await api.get(`/inventory-movements/stats/${productId}`);
    return response.data?.data || response.data || {};
  },

  /**
   * Create manual movement/adjustment
   */
  create: async (movementData) => {
    const response = await api.post('/inventory-movements', movementData);
    return response.data;
  },
};

// ============================================
// EXPENSES API
// ============================================
export const expensesAPI = {
  /**
   * List all expenses with optional filters
   */
  list: async (params = {}) => {
    const response = await api.get('/expenses', { params });
    // Backend returns { success: true, data: [...] }
    return response.data?.data || response.data || [];
  },

  /**
   * Get expense by ID
   */
  getById: async (id) => {
    const response = await api.get(`/expenses/${id}`);
    return response.data;
  },

  /**
   * Create new expense
   */
  create: async (expenseData) => {
    const response = await api.post('/expenses', expenseData);
    return response.data;
  },

  /**
   * Update expense
   */
  update: async (id, expenseData) => {
    const response = await api.put(`/expenses/${id}`, expenseData);
    return response.data;
  },

  /**
   * Delete expense
   */
  delete: async (id) => {
    const response = await api.delete(`/expenses/${id}`);
    return response;
  },
};

// ============================================
// INVENTORY API
// ============================================
export const inventoryAPI = {
  /**
   * List all inventory records
   */
  list: async (params = {}) => {
    const response = await api.get('/inventory', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get inventory by ID
   */
  getById: async (id) => {
    const response = await api.get(`/inventory/${id}`);
    return response.data;
  },

  /**
   * Add inventory movement (IN/OUT)
   */
  addMovement: async (movementData) => {
    const response = await api.post('/inventory/movements', movementData);
    return response.data;
  },

  /**
   * Create inventory record
   */
  create: async (inventoryData) => {
    const response = await api.post('/inventory', inventoryData);
    return response.data;
  },

  /**
   * Update inventory
   */
  update: async (id, inventoryData) => {
    const response = await api.put(`/inventory/${id}`, inventoryData);
    return response.data;
  },

  /**
   * Delete inventory
   */
  delete: async (id) => {
    const response = await api.delete(`/inventory/${id}`);
    return response;
  },
};

// ============================================
// PAYMENTS API
// ============================================
export const paymentsAPI = {
  /**
   * List all payments
   */
  list: async (params = {}) => {
    const response = await api.get('/payments', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get payment by ID
   */
  getById: async (id) => {
    const response = await api.get(`/payments/${id}`);
    return response.data;
  },

  /**
   * Create new payment
   */
  create: async (paymentData) => {
    const response = await api.post('/payments', paymentData);
    return response.data;
  },

  /**
   * Update payment
   */
  update: async (id, paymentData) => {
    const response = await api.put(`/payments/${id}`, paymentData);
    return response.data;
  },

  /**
   * Delete payment
   */
  delete: async (id) => {
    const response = await api.delete(`/payments/${id}`);
    return response;
  },
};

// ============================================
// DELIVERY NOTES API
// ============================================
export const deliveryNotesAPI = {
  /**
   * List all delivery notes
   */
  list: async (params = {}) => {
    const response = await api.get('/delivery-notes', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get delivery note by ID
   */
  getById: async (id) => {
    const response = await api.get(`/delivery-notes/${id}`);
    return response.data;
  },

  /**
   * Create new delivery note
   */
  create: async (deliveryNoteData) => {
    const response = await api.post('/delivery-notes', deliveryNoteData);
    return response.data;
  },

  /**
   * Update delivery note
   */
  update: async (id, deliveryNoteData) => {
    const response = await api.put(`/delivery-notes/${id}`, deliveryNoteData);
    return response.data;
  },

  /**
   * Delete delivery note
   */
  delete: async (id) => {
    const response = await api.delete(`/delivery-notes/${id}`);
    return response;
  },
};

// ============================================
// SETTINGS API
// ============================================
export const settingsAPI = {
  /**
   * Get company settings
   */
  getCompany: async () => {
    const response = await api.get('/settings/company');
    return response.data;
  },

  /**
   * Update company settings
   */
  updateCompany: async (settingsData) => {
    const response = await api.put('/settings/company', settingsData);
    return response.data;
  },

  /**
   * Get document settings
   */
  getDocuments: async () => {
    const response = await api.get('/settings/documents');
    return response.data;
  },

  /**
   * Update document settings
   */
  updateDocuments: async (settingsData) => {
    const response = await api.put('/settings/documents', settingsData);
    return response.data;
  },
};

// ============================================
// DGI API
// ============================================
export const dgiAPI = {
  /**
   * Get DGI configuration
   */
  getConfig: async () => {
    const response = await api.get('/dgi/config');
    return response.data;
  },

  /**
   * Update DGI configuration
   */
  updateConfig: async (configData) => {
    const response = await api.put('/dgi/config', configData);
    return response.data;
  },

  /**
   * Normalize invoice with DGI
   */
  normalizeInvoice: async (invoiceId) => {
    const response = await api.post(`/dgi/invoices/${invoiceId}/normalize`);
    return response.data;
  },

  /**
   * Get normalized invoice status
   */
  getInvoiceStatus: async (invoiceId) => {
    const response = await api.get(`/dgi/invoices/${invoiceId}/status`);
    return response.data;
  },

  /**
   * List all normalized invoices
   */
  listNormalized: async (params = {}) => {
    const response = await api.get('/dgi/normalized', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Cancel normalized invoice
   */
  cancelNormalized: async (normalizedId, reason) => {
    const response = await api.post(`/dgi/normalized/${normalizedId}/cancel`, { reason });
    return response.data;
  },
};

// ============================================
// WORKFLOW API
// ============================================
export const workflowAPI = {
  /**
   * List workflow rules
   */
  listRules: async () => {
    const response = await api.get('/workflow/rules');
    return response.data?.data || response.data || [];
  },

  /**
   * Get workflow rule by ID
   */
  getRuleById: async (id) => {
    const response = await api.get(`/workflow/rules/${id}`);
    return response.data;
  },

  /**
   * Create workflow rule
   */
  createRule: async (ruleData) => {
    const response = await api.post('/workflow/rules', ruleData);
    return response.data;
  },

  /**
   * Update workflow rule
   */
  updateRule: async (id, ruleData) => {
    const response = await api.put(`/workflow/rules/${id}`, ruleData);
    return response.data;
  },

  /**
   * Delete workflow rule
   */
  deleteRule: async (id) => {
    const response = await api.delete(`/workflow/rules/${id}`);
    return response;
  },

  /**
   * Approve invoice
   */
  approveInvoice: async (invoiceId, userId, comment = '') => {
    const response = await api.post(`/workflow/invoices/${invoiceId}/approve`, { userId, comment });
    return response.data;
  },

  /**
   * Reject invoice
   */
  rejectInvoice: async (invoiceId, userId, comment) => {
    const response = await api.post(`/workflow/invoices/${invoiceId}/reject`, { userId, comment });
    return response.data;
  },

  /**
   * Approve expense
   */
  approveExpense: async (expenseId, userId, comment = '') => {
    const response = await api.post(`/workflow/expenses/${expenseId}/approve`, { userId, comment });
    return response.data;
  },

  /**
   * Reject expense
   */
  rejectExpense: async (expenseId, userId, comment) => {
    const response = await api.post(`/workflow/expenses/${expenseId}/reject`, { userId, comment });
    return response.data;
  },

  /**
   * Get approval history (works for both invoices and expenses)
   */
  getApprovalHistory: async (entityType, entityId) => {
    const response = await api.get(`/workflow/history/${entityType}/${entityId}`);
    return response.data?.data || response.data || [];
  },
};

// ============================================
// USERS API
// ============================================
export const usersAPI = {
  /**
   * List all users
   */
  list: async (params = {}) => {
    const response = await api.get('/users', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get user by ID
   */
  getById: async (id) => {
    const response = await api.get(`/users/${id}`);
    return response.data;
  },

  /**
   * Create new user
   */
  create: async (userData) => {
    const response = await api.post('/users', userData);
    return response.data;
  },

  /**
   * Update user
   */
  update: async (id, userData) => {
    const response = await api.put(`/users/${id}`, userData);
    return response.data;
  },

  /**
   * Delete user
   */
  delete: async (id) => {
    const response = await api.delete(`/users/${id}`);
    return response;
  },
};

// ============================================
// TENANTS API
// ============================================
export const tenantsAPI = {
  /**
   * Get current user's tenant
   */
  getMyTenant: async () => {
    const response = await api.get('/tenants/me');
    return response; // Interceptor already extracts .data
  },

  /**
   * List all tenants
   */
  list: async (params = {}) => {
    const response = await api.get('/tenants', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get tenant by ID
   */
  getById: async (id) => {
    const response = await api.get(`/tenants/${id}`);
    return response.data;
  },

  /**
   * Create new tenant
   */
  create: async (tenantData) => {
    const response = await api.post('/tenants', tenantData);
    return response.data;
  },

  /**
   * Update tenant
   */
  update: async (id, tenantData) => {
    const response = await api.put(`/tenants/${id}`, tenantData);
    return response.data;
  },

  /**
   * Delete tenant
   */
  delete: async (id) => {
    const response = await api.delete(`/tenants/${id}`);
    return response;
  },
};

/**
 * Licenses API
 */
export const licensesAPI = {
  /**
   * Get current tenant's license
   */
  getTenantLicense: async () => {
    const response = await api.get('/licenses/tenant/current');
    return response.data;
  },

  /**
   * List all licenses
   */
  list: async (params = {}) => {
    const response = await api.get('/licenses', { params });
    return response.data?.data || response.data || [];
  },

  /**
   * Get license by ID or key
   */
  getById: async (id) => {
    const response = await api.get(`/licenses/${id}`);
    return response.data;
  },

  /**
   * Generate new licenses
   */
  generate: async (tier, count, durationMonths) => {
    const response = await api.post('/licenses/generate', {
      tier,
      count,
      durationMonths
    });
    return response.data;
  },

  /**
   * Assign license to tenant
   */
  assign: async (licenseKey, tenantId) => {
    const response = await api.post('/licenses/assign', {
      licenseKey,
      tenantId
    });
    return response.data;
  },

  /**
   * Revoke license
   */
  revoke: async (id) => {
    const response = await api.put(`/licenses/${id}/revoke`);
    return response.data;
  },

  /**
   * Delete license
   */
  delete: async (id) => {
    const response = await api.delete(`/licenses/${id}`);
    return response;
  },
};

/**
 * Roles API
 */
export const rolesAPI = {
  /**
   * List all roles for a specific tenant (or current tenant if not specified)
   * @param {string} tenantId - Optional tenant ID (required for ROOT_ADMIN)
   */
  list: async (tenantId) => {
    console.log(`🔍 [rolesAPI.list] Called with tenantId: ${tenantId}`);
    const url = tenantId ? `/roles?tenantId=${tenantId}` : '/roles';
    console.log(`📞 [rolesAPI.list] API URL: ${url}`);
    
    // Note: api interceptor already returns response.data, so response IS the data
    const data = await api.get(url);
    console.log(`✅ [rolesAPI.list] Data received:`, data);
    console.log(`📊 [rolesAPI.list] Number of roles:`, data?.length || 0);
    
    return data || [];
  },

  /**
   * Get role by ID with permissions
   */
  getById: async (id) => {
    const data = await api.get(`/roles/${id}`);
    return data;
  },

  /**
   * Create new role
   */
  create: async (roleData) => {
    const data = await api.post('/roles', roleData);
    return data;
  },

  /**
   * Update role
   */
  update: async (id, roleData) => {
    const data = await api.put(`/roles/${id}`, roleData);
    return data;
  },

  /**
   * Delete role
   */
  delete: async (id) => {
    const data = await api.delete(`/roles/${id}`);
    return data;
  },

  /**
   * Get role permissions
   */
  getPermissions: async (id) => {
    const data = await api.get(`/roles/${id}/permissions`);
    return data || [];
  },

  /**
   * Update role permissions
   */
  updatePermissions: async (id, permissions) => {
    const data = await api.put(`/roles/${id}/permissions`, { permissions });
    return data;
  },
};

/**
 * API CREDENTIALS API
 */
export const apiCredentialsAPI = {
  /**
   * List all API credentials for current tenant
   */
  list: async () => {
    const response = await api.get('/api-credentials');
    return response.data || response || [];
  },

  /**
   * Get API credential by ID
   */
  getById: async (id) => {
    const response = await api.get(`/api-credentials/${id}`);
    return response.data || response;
  },

  /**
   * Create new API credential
   */
  create: async (credentialData) => {
    const response = await api.post('/api-credentials', credentialData);
    return response.data || response;
  },

  /**
   * Update API credential
   */
  update: async (id, credentialData) => {
    const response = await api.put(`/api-credentials/${id}`, credentialData);
    return response.data || response;
  },

  /**
   * Delete API credential
   */
  delete: async (id) => {
    const response = await api.delete(`/api-credentials/${id}`);
    return response.data || response;
  },

  /**
   * Test API credential connection
   */
  test: async (id) => {
    const response = await api.post(`/api-credentials/${id}/test`);
    return response.data || response;
  },
};

// Export default api instance for custom requests
export default api;
