
export enum WorkflowStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  VALIDATED = 'VALIDATED',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED'
}

export enum PartnerType {
  CLIENT = 'CLIENT',
  SUPPLIER = 'SUPPLIER'
}

export enum LicenseTier {
  TRIAL = 'TRIAL',
  BASIC = 'BASIC',
  PRO = 'PRO',
  ENTERPRISE = 'ENTERPRISE'
}

export type Currency = 'USD' | 'CDF' | 'EUR';

export interface Address {
  street: string;
  city: string;
  country: string;
  zip: string;
}

export interface Partner {
  id: string;
  name: string;
  type: PartnerType;
  email: string;
  phone: string;
  taxId: string;
  address: Address;
  balance: number;
  tenantId?: string; // For multi-tenant isolation
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  stockLevel: number;
  minStock: number;
  priceDetails: {
    cost: number;
    selling: number;
  };
  unit: string;
  tenantId?: string; // For multi-tenant isolation
}

export interface InvoiceItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  total: number;
}

export interface InvoiceHistoryEntry {
  id: string;
  timestamp: string;
  action: 'CREATED' | 'EDITED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'VALIDATED' | 'PAID' | 'CANCELLED';
  userName: string;
  userRole?: string;
  details?: string;
  changes?: Record<string, { from: any; to: any }>;
}

export interface Invoice {
  id: string;
  reference: string;
  type: 'INVOICE' | 'PROFORMA' | 'QUOTE' | 'ORDER' | 'CREDIT_NOTE' | 'DEBIT_NOTE';
  partnerId: string;
  partnerName: string;
  date: string;
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number; // Tax rate as percentage (e.g., 20 for 20%)
  taxAmount: number;
  // Discount (optional). `discountType` chooses between percentage of subtotal
  // and a fixed amount in the invoice currency. `discountAmount` is the computed
  // monetary value that was actually applied.
  discountType?: 'PERCENT' | 'AMOUNT';
  discountValue?: number;
  discountAmount?: number;
  total: number;
  currency: Currency;
  status: WorkflowStatus;
  notes?: string;
  externalReference?: string;
  proformaReference?: string; // 🔍 Reference to original DRAFT/PROFORMA for traceability
  draftReference?: string; // 🔍 Original DRAFT reference when invoice is approved
  paymentMethod?: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CARD' | 'CHEQUE';
  tenantId?: string; // For multi-tenant isolation
  
  // DGI Normalization status (from backend)
  dgiReference?: string;  // Code DGI attribué à la facture normalisée
  dgiStatus?: string;     // Statut DGI: NORMALIZED, FAILED, CANCELLED
  
  // Audit & Traceability
  createdBy?: string;
  createdAt?: string;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  history?: InvoiceHistoryEntry[];
  
  // 🔐 Approval Chain Tracking
  approvalHistory?: {
    level: number;
    approvedBy: string;
    approvedById: string;
    approvedAt: string;
    ruleId: string;
  }[];
  currentApprovalLevel?: number; // Niveau actuel d'approbation (0 = pas encore approuvé)

  // ❌ Cancellation / Credit-note metadata
  voidedAt?: string;
  voidReason?: string;
  voidedBy?: string;
  creditNoteOf?: string;              // id of the original invoice if this row is a credit note
  cancelledByCreditNoteId?: string;   // id of the credit note that cancelled this invoice
  debitNoteOf?: string;               // id of the original invoice if this row is a debit note
  correctedByDebitNoteId?: string;    // id of the debit note that corrected this invoice
}

export interface Expense {
  id: string;
  date: string;
  reference?: string;
  category: string;
  description: string;
  amount: number;
  currency: Currency;
  paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CARD';
  vendor?: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'VALIDATED' | 'REJECTED' | 'CANCELLED';
  currentApprovalLevel?: number;
  createdBy?: string;
  receiptUrl?: string;
  tenantId?: string; // For multi-tenant isolation
  
  // 🔐 Approval Chain Tracking
  approvalHistory?: {
    level: number;
    approvedBy: string;
    approvedById: string;
    approvedAt: string;
    ruleId: string;
    isRejection?: boolean;
    rejectionComment?: string;
  }[];
}

export interface PaymentHistoryEntry {
  id: string;
  date: string;
  amount: number;
  method: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CARD' | 'CHECK';
  note?: string;
  recordedBy?: string;
  recordedAt: string;
}

export interface Payment {
  id: string;
  reference: string;
  invoiceId: string;
  invoiceReference: string;
  partnerName: string;
  date: string;
  amount: number; // Total amount paid so far
  currency: Currency;
  method: 'CASH' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CARD' | 'CHECK'; // Method of last payment
  type: 'INCOMING' | 'OUTGOING'; // INCOMING for Invoices, OUTGOING for Orders
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED'; // Track payment status
  note?: string;
  createdAt?: string;
  completedAt?: string;
  paymentHistory?: PaymentHistoryEntry[]; // Track all partial payments
  tenantId?: string; // For multi-tenant isolation
}

export interface Company {
  id: string;
  name: string;
  email?: string;
  licenseTier?: LicenseTier;
  licenseKey?: string;
  expiresAt?: string;
  active: boolean;
  usersCount: number;
}

export interface StatCard {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'neutral';
  icon: string;
}

// --- GLOBAL SETTINGS TYPES ---

export interface CompanySettings {
  tenantId: string; // 🔒 Multi-tenant isolation
  name: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string;
  // Legal & Banking
  rccm: string;
  idNat: string;
  nif: string;
  tvaNum: string;
  capitalSocial: string;
  bankReference: string;
}

export interface DocumentSettings {
  tenantId: string; // 🔒 Multi-tenant isolation
  primaryColor: string;
  showTaxColumn: boolean;
  showDiscountColumn: boolean;
  footerNotes: string;
  invoicePrefix: string;
  quotePrefix: string;
  orderPrefix: string;
  deliveryNotePrefix: string;
  invoiceCounter: number;
  quoteCounter: number;
  orderCounter: number;
  deliveryNoteCounter: number;
  invoiceTemplate?: string; // Selected template for invoices
  quoteTemplate?: string; // Selected template for quotes
  templateStyle: 'MODERN_ORANGE'; // Un seul template disponible
}

export interface ApprovalNotification {
  id: string;
  tenantId: string;  // 🔒 CRITICAL: Tenant isolation
  invoiceId?: string;
  invoiceReference?: string;
  invoiceType?: string;
  expenseId?: string;
  expenseReference?: string;
  entityType?: 'INVOICE' | 'ORDER' | 'EXPENSE';
  partnerName?: string;
  amount: number;
  currency: Currency;
  submittedBy: string;
  submittedAt: string;
  message: string;
  // Workflow assignment fields
  assignedToUserId?: string;  // ID of the user who must approve
  assignedToRole?: string;     // Role required for approval
  workflowRuleId?: string;     // ID of the applied workflow rule
}

export interface DeliveryNote {
  id: string;
  reference: string;
  invoiceId: string;
  invoiceReference: string;
  partnerName: string;
  deliveryDate: string;
  deliveryAddress: string;
  items: InvoiceItem[];
  notes?: string;
  tenantId?: string; // For multi-tenant isolation
  
  // Delivery Information
  recipientName?: string;
  recipientPhone?: string;
  recipientSignature?: string;
  
  // Transport Information
  driverName?: string;
  driverPhone?: string;
  vehicleNumber?: string;
  
  // Status & Timestamps
  status: 'PENDING' | 'IN_TRANSIT' | 'DELIVERED' | 'RETURNED';
  createdBy?: string;
  createdAt?: string;
  deliveredAt?: string;
  deliveredBy?: string;
}

export interface TenantUser {
  id: string;
  tenantId: string; // Company ID for isolation
  name: string;
  email: string;
  role: string; // ENUM legacy value (ADMIN, MANAGER, USER, etc.)
  role_id?: string; // UUID FK to roles table (new system)
  permissions?: string | string[]; // User permissions (can be string or array)
  status: 'Active' | 'Inactive';
  password: string; // Hashed password (use bcrypt in production)
  requirePasswordChange?: boolean; // Force password reset on first login
  createdAt?: string;
  lastLogin?: string;
}

export interface TenantRole {
  id: string;
  tenantId: string;
  name: string;
  permissions: string[];
}

export interface TenantFeature {
  id: string;
  name: string;
  desc: string;
  active: boolean;
}

// Partner Account Statement Types
export interface StatementLine {
  date: string;
  reference: string;
  description: string;
  type: 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE' | 'DEBIT_NOTE';
  debit: number;  // Amounts owed by customer (invoices)
  credit: number; // Amounts paid by customer (payments)
  balance: number; // Running balance
  currency: Currency; // Currency for this line
  invoiceId?: string;
  paymentId?: string;
  status?: WorkflowStatus;
}

export interface CurrencyStatement {
  currency: Currency;
  openingBalance: number;
  lines: StatementLine[];
  totalDebits: number;   // Total invoiced in this currency
  totalCredits: number;  // Total paid in this currency
  closingBalance: number; // Final balance in this currency
}

export interface PartnerStatement {
  partnerId: string;
  partnerName: string;
  partnerType: PartnerType;
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  currencyStatements: CurrencyStatement[]; // One statement per currency
}

// 🇨🇩 DGI (Direction Générale des Impôts) RDC - Normalized Invoice Types

export enum NormalizedInvoiceStatus {
  NOT_NORMALIZED = 'NOT_NORMALIZED',       // Facture non normalisée
  NORMALIZING = 'NORMALIZING',             // En cours de normalisation
  NORMALIZED = 'NORMALIZED',               // Normalisée avec succès
  NORMALIZATION_FAILED = 'NORMALIZATION_FAILED', // Échec de normalisation
  NORMALIZATION_ERROR = 'NORMALIZATION_ERROR'    // Erreur technique
}

export interface DGISignature {
  signatureValue: string;      // Signature électronique de la DGI
  signatureDate: string;        // Date de signature
  signatureReference: string;   // Référence unique DGI
  certificateNumber: string;    // Numéro de certificat
  fiscalYear: string;           // Année fiscale
}

export interface DGIQRCode {
  qrCodeData: string;          // Données du QR code
  qrCodeImage?: string;        // Image base64 du QR code
  verificationUrl: string;     // URL de vérification en ligne
}

export interface NormalizedInvoiceData {
  id: string;
  invoiceId: string;           // ID de la facture originale
  tenantId: string;            // 🔒 CRITICAL: Tenant isolation
  
  // Statut de normalisation
  status: NormalizedInvoiceStatus;
  
  // Données DGI
  dgiSignature?: DGISignature;
  dgiQRCode?: DGIQRCode;
  dgiReference?: string;       // Référence unique attribuée par la DGI
  dgiValidationDate?: string;  // Date de validation par la DGI
  
  // Informations de normalisation
  normalizedAt?: string;       // Date/heure de normalisation
  normalizedBy?: string;       // Utilisateur qui a normalisé
  normalizationAttempts: number; // Nombre de tentatives
  lastAttemptAt?: string;      // Date de dernière tentative
  
  // Réponse API
  apiResponse?: any;           // Réponse complète de l'API DGI
  errorMessage?: string;       // Message d'erreur si échec
  errorCode?: string;          // Code d'erreur API
  
  // Audit trail
  createdAt: string;
  updatedAt: string;
}

// Configuration API DGI par tenant
export interface DGIApiConfig {
  id: string;
  tenantId: string;            // 🔒 CRITICAL: Tenant isolation
  
  // Identifiants DGI
  nif: string;                 // Numéro d'Identification Fiscale
  companyName: string;         // Nom de l'entreprise
  taxOffice: string;           // Bureau des impôts de rattachement
  
  // Configuration API
  apiUrl: string;              // URL de l'API DGI
  apiKey?: string;             // Clé API si requise
  apiToken?: string;           // Token d'authentification
  apiVersion: string;          // Version de l'API (ex: "v1", "v2")
  
  // Paramètres
  timeout: number;             // Timeout en secondes (défaut: 30)
  retryAttempts: number;       // Nombre de tentatives (défaut: 3)
  testMode: boolean;           // Mode test (sandbox)
  
  // Activation
  isActive: boolean;
  activatedAt?: string;
  activatedBy?: string;
  
  // Audit
  createdAt: string;
  updatedAt: string;
}

