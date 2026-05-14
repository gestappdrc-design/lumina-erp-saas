
import { Company, Invoice, LicenseTier, Partner, PartnerType, Product, WorkflowStatus, Expense, Payment, DeliveryNote, DGIApiConfig, NormalizedInvoiceData, NormalizedInvoiceStatus } from './types';

export const MOCK_COMPANIES: Company[] = [
  { id: 'c1', name: 'GestApp', licenseTier: LicenseTier.ENTERPRISE, licenseKey: 'KEY-ENT-8821', expiresAt: '2025-12-31', active: true, usersCount: 12 },
  { id: 'c2', name: 'GreenGrocers Inc', licenseTier: LicenseTier.BASIC, licenseKey: 'KEY-BAS-1102', expiresAt: '2024-06-30', active: true, usersCount: 3 },
  { id: 'c3', name: 'Rapid Logistics', licenseTier: LicenseTier.PRO, licenseKey: 'KEY-PRO-9912', expiresAt: '2024-11-15', active: false, usersCount: 5 },
];

export const MOCK_PARTNERS: Partner[] = [
  { 
    id: 'p1', name: 'Alpha Corp', type: PartnerType.CLIENT, email: 'contact@alpha.com', phone: '+1 555 0199', 
    taxId: 'US-9921', balance: 12500, address: { street: '123 Wall St', city: 'New York', country: 'USA', zip: '10005' } 
  },
  { 
    id: 'p2', name: 'MegaParts Supply', type: PartnerType.SUPPLIER, email: 'sales@megaparts.com', phone: '+1 555 0288', 
    taxId: 'US-8812', balance: -500, address: { street: '45 Factory Ln', city: 'Detroit', country: 'USA', zip: '48201' } 
  },
  { 
    id: 'p3', name: 'Beta Retailers', type: PartnerType.CLIENT, email: 'info@beta.com', phone: '+33 1 99 22', 
    taxId: 'FR-7721', balance: 0, address: { street: '10 Rue de Rivoli', city: 'Paris', country: 'France', zip: '75001' } 
  },
];

export const MOCK_PRODUCTS: Product[] = [
  { id: 'prod1', sku: 'LAP-001', name: 'Pro Laptop 15"', stockLevel: 45, minStock: 10, priceDetails: { cost: 800, selling: 1200 }, unit: 'pcs' },
  { id: 'prod2', sku: 'MOU-002', name: 'Wireless Mouse', stockLevel: 8, minStock: 20, priceDetails: { cost: 15, selling: 35 }, unit: 'pcs' },
  { id: 'prod3', sku: 'KEY-003', name: 'Mechanical Keyboard', stockLevel: 120, minStock: 30, priceDetails: { cost: 40, selling: 90 }, unit: 'pcs' },
  { id: 'prod4', sku: 'MON-004', name: '27" 4K Monitor', stockLevel: 15, minStock: 5, priceDetails: { cost: 250, selling: 450 }, unit: 'pcs' },
];

export const MOCK_INVOICES: Invoice[] = [
  {
    id: 'inv1', reference: 'INV-2024-001', type: 'INVOICE', partnerId: 'p1', partnerName: 'Alpha Corp',
    date: '2024-05-10', dueDate: '2024-06-10', status: WorkflowStatus.VALIDATED,
    items: [{ id: 'i1', productId: 'prod1', productName: 'Pro Laptop 15"', quantity: 2, unitPrice: 1200, total: 2400 }],
    subtotal: 2400, taxRate: 20, taxAmount: 480, total: 2880, currency: 'USD',
    tenantId: 'c1'
  },
  {
    id: 'inv2', reference: 'DRAFT-2024-012', type: 'INVOICE', partnerId: 'p3', partnerName: 'Beta Retailers',
    date: '2024-05-12', dueDate: '2024-06-12', status: WorkflowStatus.DRAFT,
    items: [], subtotal: 0, taxRate: 20, taxAmount: 0, total: 0, currency: 'EUR',
    tenantId: 'c1'
  },
  {
    id: 'inv3', reference: 'PO-2024-991', type: 'INVOICE', partnerId: 'p2', partnerName: 'MegaParts Supply', // Treated as Supplier Invoice
    date: '2024-05-14', dueDate: '2024-06-14', status: WorkflowStatus.PENDING_APPROVAL,
    items: [{ id: 'i2', productId: 'prod4', productName: '27" 4K Monitor', quantity: 10, unitPrice: 250, total: 2500 }],
    subtotal: 2500, taxRate: 20, taxAmount: 500, total: 3000, currency: 'USD',
    tenantId: 'c1'
  },
  // ✅ FACTURES VALIDÉES POUR TEST DGI
  {
    id: 'inv4', reference: 'INV-2024-004', type: 'INVOICE', partnerId: 'p1', partnerName: 'Alpha Corp',
    date: '2024-12-01', dueDate: '2024-12-31', status: WorkflowStatus.VALIDATED,
    items: [
      { id: 'i4', productId: 'prod1', productName: 'Pro Laptop 15"', quantity: 5, unitPrice: 1200, total: 6000 },
      { id: 'i5', productId: 'prod3', productName: 'Mechanical Keyboard', quantity: 10, unitPrice: 90, total: 900 }
    ],
    subtotal: 6900, taxRate: 16, taxAmount: 1104, total: 8004, currency: 'USD',
    tenantId: 'c1'
  },
  {
    id: 'inv5', reference: 'INV-2024-005', type: 'INVOICE', partnerId: 'p3', partnerName: 'Beta Retailers',
    date: '2024-12-03', dueDate: '2024-12-31', status: WorkflowStatus.VALIDATED,
    items: [
      { id: 'i6', productId: 'prod4', productName: '27" 4K Monitor', quantity: 3, unitPrice: 450, total: 1350 }
    ],
    subtotal: 1350, taxRate: 16, taxAmount: 216, total: 1566, currency: 'USD',
    tenantId: 'c1'
  },
  {
    id: 'inv6', reference: 'INV-2024-006', type: 'INVOICE', partnerId: 'p1', partnerName: 'Alpha Corp',
    date: '2024-12-05', dueDate: '2024-12-31', status: WorkflowStatus.VALIDATED,
    items: [
      { id: 'i7', productId: 'prod2', productName: 'Wireless Mouse', quantity: 50, unitPrice: 35, total: 1750 }
    ],
    subtotal: 1750, taxRate: 16, taxAmount: 280, total: 2030, currency: 'USD',
    tenantId: 'c1'
  },
];

export const MOCK_EXPENSES: Expense[] = [
  {
    id: 'exp1', date: '2024-05-20', category: 'Office Supplies', description: 'Printer paper and toner',
    amount: 150.00, currency: 'USD', paymentMethod: 'CARD', status: 'APPROVED', vendor: 'Office Depot'
  },
  {
    id: 'exp2', date: '2024-05-22', category: 'Travel', description: 'Taxi to Airport',
    amount: 45000, currency: 'CDF', paymentMethod: 'CASH', status: 'PENDING', vendor: 'City Taxi'
  },
  {
    id: 'exp3', date: '2024-05-25', category: 'Utilities', description: 'Internet Bill May 2024',
    amount: 85.00, currency: 'USD', paymentMethod: 'MOBILE_MONEY', status: 'APPROVED', vendor: 'CanalBox'
  }
];

export const MOCK_PAYMENTS: Payment[] = [
    {
        id: 'pay1', reference: 'PAY-001', invoiceId: 'inv_old_1', invoiceReference: 'INV-2024-000',
        partnerName: 'Alpha Corp', date: '2024-05-01', amount: 1200, currency: 'USD', 
        method: 'BANK_TRANSFER', type: 'INCOMING', status: 'COMPLETED',
        createdAt: '2024-05-01T10:00:00Z', completedAt: '2024-05-01T14:30:00Z',
        paymentHistory: [
            {
                id: 'hist1',
                date: '2024-05-01',
                amount: 1200,
                method: 'BANK_TRANSFER',
                note: 'Full payment',
                recordedAt: '2024-05-01T14:30:00Z'
            }
        ]
    }
];

export const MOCK_DELIVERY_NOTES: DeliveryNote[] = [
  {
    id: 'dn1',
    reference: 'DN-2024-0001',
    invoiceId: 'inv1',
    invoiceReference: 'INV-2024-001',
    partnerName: 'Alpha Corp',
    deliveryDate: '2024-12-10',
    deliveryAddress: '123 Wall St, New York, USA 10005',
    items: [
      { id: 'item1', productId: 'prod1', productName: 'Pro Laptop 15"', quantity: 5, unitPrice: 1200, total: 6000 },
      { id: 'item2', productId: 'prod4', productName: '27" 4K Monitor', quantity: 3, unitPrice: 450, total: 1350 }
    ],
    notes: 'Handle with care. Fragile electronics.',
    recipientName: 'John Smith',
    recipientPhone: '+1 555 0199',
    driverName: 'Mike Johnson',
    driverPhone: '+1 555 7788',
    vehicleNumber: 'NY-ABC-1234',
    status: 'DELIVERED',
    createdBy: 'Jonathan Nkunga',
    createdAt: '2024-12-05T10:00:00Z',
    deliveredAt: '2024-12-10T14:30:00Z',
    deliveredBy: 'John Smith'
  },
  {
    id: 'dn2',
    reference: 'DN-2024-0002',
    invoiceId: 'inv2',
    invoiceReference: 'INV-2024-002',
    partnerName: 'Beta Retailers',
    deliveryDate: '2024-12-06',
    deliveryAddress: '10 Rue de Rivoli, Paris, France 75001',
    items: [
      { id: 'item3', productId: 'prod2', productName: 'Wireless Mouse', quantity: 50, unitPrice: 35, total: 1750 },
      { id: 'item4', productId: 'prod3', productName: 'Mechanical Keyboard', quantity: 30, unitPrice: 90, total: 2700 }
    ],
    notes: 'Delivery scheduled for morning hours.',
    recipientName: 'Marie Dubois',
    recipientPhone: '+33 1 99 22',
    driverName: 'Pierre Martin',
    driverPhone: '+33 6 12 34 56',
    vehicleNumber: 'FR-DEF-5678',
    status: 'IN_TRANSIT',
    createdBy: 'Jonathan Nkunga',
    createdAt: '2024-12-04T09:00:00Z'
  },
  {
    id: 'dn3',
    reference: 'DN-2024-0003',
    invoiceId: 'inv3',
    invoiceReference: 'INV-2024-003',
    partnerName: 'Alpha Corp',
    deliveryDate: '2024-12-08',
    deliveryAddress: '123 Wall St, New York, USA 10005',
    items: [
      { id: 'item5', productId: 'prod1', productName: 'Pro Laptop 15"', quantity: 10, unitPrice: 1200, total: 12000 }
    ],
    recipientName: 'John Smith',
    recipientPhone: '+1 555 0199',
    status: 'PENDING',
    createdBy: 'Jonathan Nkunga',
    createdAt: '2024-12-05T15:00:00Z'
  }
];

// ==========================================
// 🆕 DGI NORMALIZED INVOICES - MOCK DATA
// ==========================================

export const MOCK_DGI_CONFIG: DGIApiConfig = {
  id: 'dgi_config_1',
  tenantId: 'c1',  // GestApp
  companyName: 'GestApp',
  nif: 'A1234567890Z',
  taxOffice: 'CDI de Kinshasa/Gombe',
  apiUrl: 'https://api.dgi.gouv.cd/emcef/v1',
  apiKey: 'test_api_key_demo_123456789',
  apiToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJsdW1pbmEiLCJuaWYiOiJBMTIzNDU2Nzg5MFoifQ.demo_token',
  apiVersion: 'v1',
  timeout: 30,
  retryAttempts: 3,
  testMode: true,
  isActive: true,
  activatedAt: '2024-12-01T08:00:00Z',
  activatedBy: 'admin@techsolutions.com',
  createdAt: '2024-12-01T08:00:00Z',
  updatedAt: '2024-12-01T08:00:00Z'
};

export const MOCK_NORMALIZED_INVOICES: NormalizedInvoiceData[] = [
  // ✅ Facture déjà normalisée (INV-2024-001)
  {
    id: 'norm1',
    tenantId: 'c1',  // GestApp
    invoiceId: 'inv1',
    status: NormalizedInvoiceStatus.NORMALIZED,
    dgiSignature: {
      signatureValue: 'DGI-SIG-A7F3E9D2C1B8F456E123',
      signatureDate: '2024-12-06T10:30:00Z',
      signatureReference: 'DGI-REF-2024120601',
      certificateNumber: 'CERT-DGI-8821',
      fiscalYear: '2024'
    },
    dgiQRCode: {
      qrCodeData: 'DGI-INV-2024-001-A7F3E9D2C1B8F456E123',
      qrCodeImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      verificationUrl: 'https://verify.dgi.gouv.cd/INV-2024-001'
    },
    dgiReference: 'DGI-REF-2024120601',
    dgiValidationDate: '2024-12-06T10:30:00Z',
    apiResponse: {
      success: true,
      message: 'Facture normalisée avec succès',
      timestamp: '2024-12-06T10:30:00Z'
    },
    normalizedAt: '2024-12-06T10:30:00Z',
    normalizedBy: 'admin@gestapp.com',
    normalizationAttempts: 1,
    lastAttemptAt: '2024-12-06T10:29:45Z',
    createdAt: '2024-12-06T10:29:45Z',
    updatedAt: '2024-12-06T10:30:00Z'
  }
];

