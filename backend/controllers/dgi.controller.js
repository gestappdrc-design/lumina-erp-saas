const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');

// ============================================
// HELPER: Get DGI credentials from api_credentials table
// ============================================
const getDgiCredentials = async (tenantId) => {
  const credentials = await db.query(
    `SELECT id, config_data, status 
     FROM api_credentials 
     WHERE tenant_id = ? AND service_id = 'dgi_rdc' AND status = 'CONNECTED'
     LIMIT 1`,
    [tenantId]
  );

  if (!credentials || credentials.length === 0) {
    return null;
  }

  const cred = credentials[0];
  const configData = JSON.parse(cred.config_data);
  
  return {
    id: cred.id,
    companyName: configData.companyName,
    nif: configData.nif,
    taxOffice: configData.taxOffice,
    baseUrl: configData.baseUrl,
    environment: configData.environment,
    apiKey: configData.apiKey,
    accessToken: configData.accessToken,
    apiVersion: configData.apiVersion || 'v1',
    timeout: parseInt(configData.timeout) || 30,
    maxRetries: parseInt(configData.maxRetries) || 3
  };
};

// ============================================
// HELPER: Call DGI API (Test or Production)
// ============================================
const callDgiApi = async (credentials, invoice, items, partner) => {
  const isTestMode = credentials.environment === 'Test';
  
  // Build invoice data for DGI API
  const invoiceData = {
    merchant: {
      nif: credentials.nif,
      companyName: credentials.companyName,
      taxOffice: credentials.taxOffice
    },
    invoice: {
      reference: invoice.reference,
      date: invoice.date || invoice.created_at,
      dueDate: invoice.due_date,
      type: invoice.type === 'CREDIT_NOTE' ? 'AVOIR' : 'FACTURE',
      currency: invoice.currency || 'CDF',
      subtotal: parseFloat(invoice.subtotal) || 0,
      taxAmount: parseFloat(invoice.tax_amount) || 0,
      total: parseFloat(invoice.total) || 0,
      taxRate: 16
    },
    customer: partner ? {
      name: partner.name,
      nif: partner.nif || null,
      address: partner.address || null,
      phone: partner.phone || null
    } : null,
    items: (items || []).map(item => ({
      description: item.description,
      quantity: parseFloat(item.quantity) || 1,
      unitPrice: parseFloat(item.unit_price) || 0,
      total: parseFloat(item.total) || 0,
      taxRate: 16
    }))
  };

  // TEST MODE: Simulate DGI response
  if (isTestMode) {
    console.log('[DGI] Mode TEST - Simulation');
    await new Promise(resolve => setTimeout(resolve, 800));
    
    const year = new Date().getFullYear();
    const timestamp = Date.now();
    const randomHex = () => Math.floor(Math.random() * 16).toString(16).toUpperCase();
    
    return {
      success: true,
      data: {
        mef: `MEF${credentials.nif.slice(0, 5)}${year}${String(timestamp).slice(-8)}`,
        nim: `NIM${year}${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`,
        dgiCode: `DGI-CD-${year}-${String(timestamp).slice(-10)}`,
        signature: `SHA256:${Array(64).fill(0).map(() => randomHex()).join('')}`,
        qrCodeData: JSON.stringify({
          nif: credentials.nif,
          ref: invoice.reference,
          amount: invoice.total,
          date: new Date().toISOString(),
          verify: `https://impots.gouv.cd/verify/${invoice.reference}`
        }),
        normalizedAt: new Date().toISOString()
      }
    };
  }

  // PRODUCTION MODE: Real API call
  console.log('[DGI] Mode PRODUCTION - Appel API');
  
  try {
    const response = await axios({
      method: 'POST',
      url: `${credentials.baseUrl}/invoices/normalize`,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${credentials.accessToken}`,
        'X-API-Key': credentials.apiKey,
        'X-API-Version': credentials.apiVersion
      },
      data: invoiceData,
      timeout: credentials.timeout * 1000
    });

    const dgiData = response.data;
    
    return {
      success: true,
      data: {
        mef: dgiData.mef || dgiData.MEF,
        nim: dgiData.nim || dgiData.NIM,
        dgiCode: dgiData.dgiCode || dgiData.code || dgiData.reference,
        signature: dgiData.signature || dgiData.digitalSignature,
        qrCodeData: dgiData.qrCode || dgiData.qrCodeData || JSON.stringify(dgiData),
        normalizedAt: dgiData.timestamp || new Date().toISOString()
      }
    };

  } catch (error) {
    console.error('[DGI] API Error:', error.message);
    
    if (error.response) {
      return {
        success: false,
        error: {
          code: `DGI_ERROR_${error.response.status}`,
          message: error.response.data?.message || `Erreur DGI: ${error.response.status}`
        }
      };
    } else if (error.code === 'ECONNABORTED') {
      return {
        success: false,
        error: {
          code: 'DGI_TIMEOUT',
          message: `Timeout (${credentials.timeout}s)`
        }
      };
    } else {
      return {
        success: false,
        error: {
          code: 'DGI_CONNECTION_ERROR',
          message: `Connexion impossible: ${error.message}`
        }
      };
    }
  }
};

// Get DGI configuration
exports.getDgiConfig = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant ID required' });
    }

    const credentials = await getDgiCredentials(tenantId);
    if (!credentials) {
      return res.json({
        success: true,
        data: null,
        message: 'DGI non configure. Ajoutez vos identifiants dans API Keys.'
      });
    }

    res.json({
      success: true,
      data: {
        companyName: credentials.companyName,
        nif: credentials.nif,
        taxOffice: credentials.taxOffice,
        baseUrl: credentials.baseUrl,
        environment: credentials.environment,
        apiVersion: credentials.apiVersion,
        isConfigured: true
      }
    });
  } catch (error) {
    next(error);
  }
};

// Update DGI configuration (redirect to API Keys)
exports.updateDgiConfig = async (req, res, next) => {
  res.status(400).json({
    success: false,
    message: 'Utilisez le module API Keys pour configurer DGI RDC.'
  });
};

// NORMALIZE INVOICE
exports.normalizeInvoice = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const tenantId = req.tenantId;
    const userId = req.userId;

    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant ID required' });
    }

    // Check if already normalized
    const existing = await db.query(
      'SELECT * FROM normalized_invoices WHERE invoice_id = ? AND tenant_id = ? LIMIT 1',
      [invoiceId, tenantId]
    );

    if (existing && existing.length > 0 && existing[0].status === 'NORMALIZED') {
      return res.status(400).json({ success: false, message: 'Facture deja normalisee' });
    }

    // Get invoice
    const invoices = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [invoiceId]);
    if (!invoices || invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'Facture introuvable' });
    }

    const invoice = invoices[0];

    // Validate tenant access
    if (invoice.tenant_id !== tenantId) {
      return res.status(403).json({ success: false, message: 'Acces refuse' });
    }

    // Check invoice status
    if (invoice.status !== 'VALIDATED' && invoice.status !== 'PAID') {
      return res.status(400).json({
        success: false,
        message: 'Seules les factures VALIDEES ou PAYEES peuvent etre normalisees'
      });
    }

    // Get DGI credentials from api_credentials table
    const credentials = await getDgiCredentials(tenantId);
    if (!credentials) {
      return res.status(400).json({
        success: false,
        message: 'Configuration DGI manquante. Configurez vos identifiants DGI RDC dans API Keys.'
      });
    }

    // Parallelize independent queries (items + partner) to avoid serial waits
    const [items, partners] = await Promise.all([
      db.query('SELECT * FROM invoice_items WHERE invoice_id = ?', [invoiceId]),
      invoice.partner_id
        ? db.query('SELECT * FROM partners WHERE id = ? LIMIT 1', [invoice.partner_id])
        : Promise.resolve([])
    ]);

    const partner = partners && partners.length > 0 ? partners[0] : null;

    // Call DGI API
    console.log(`[DGI] Normalisation ${invoice.reference} - Mode: ${credentials.environment}`);
    const dgiResult = await callDgiApi(credentials, invoice, items, partner);

    const normalizedId = uuidv4();
    const normalizedAt = new Date().toISOString();

    if (dgiResult.success) {
      // Vérifier que tous les éléments essentiels sont présents
      const dgiCode = dgiResult.data.dgiCode || dgiResult.data.code || dgiResult.data.reference;
      const qrCodeData = dgiResult.data.qrCodeData || dgiResult.data.qrCode;
      const signature = dgiResult.data.signature || dgiResult.data.digitalSignature;

      if (!dgiCode || !qrCodeData || !signature) {
        // Ne pas changer le statut, retourner une erreur explicite
        return res.status(502).json({
          success: false,
          message: "La réponse de la DGI ne contient pas tous les éléments requis pour la normalisation (dgiCode, qrCode, signature). Le statut reste inchangé.",
          missing: {
            dgiCode: !!dgiCode,
            qrCodeData: !!qrCodeData,
            signature: !!signature
          }
        });
      }

      // Store normalized invoice
      await db.query(
        `INSERT INTO normalized_invoices (
          id, tenant_id, invoice_id, mef, nim, dgi_code, signature, qr_code, 
          status, normalized_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NORMALIZED', NOW(), NOW(), NOW())
        ON DUPLICATE KEY UPDATE 
          mef = VALUES(mef), nim = VALUES(nim), dgi_code = VALUES(dgi_code),
          signature = VALUES(signature), qr_code = VALUES(qr_code),
          status = 'NORMALIZED', normalized_at = NOW(), updated_at = NOW()`,
        [normalizedId, tenantId, invoiceId, dgiResult.data.mef, dgiResult.data.nim, 
         dgiCode, signature, qrCodeData]
      );

      await db.query(
        'UPDATE invoices SET dgi_reference = ?, dgi_status = ? WHERE id = ?',
        [dgiCode, 'NORMALIZED', invoiceId]
      );

      res.json({
        success: true,
        data: {
          id: normalizedId,
          invoiceId: invoiceId,
          tenantId: tenantId,
          status: 'NORMALIZED',
          dgiReference: dgiCode,
          dgiValidationDate: dgiResult.data.normalizedAt,
          normalizedAt: dgiResult.data.normalizedAt,
          normalizedBy: userId,
          normalizationAttempts: 1,
          environment: credentials.environment,
          dgiSignature: {
            signatureValue: signature,
            signatureDate: dgiResult.data.normalizedAt,
            signatureReference: dgiCode,
            certificateNumber: dgiResult.data.mef,
            fiscalYear: new Date().getFullYear().toString()
          },
          dgiQRCode: {
            qrCodeData: qrCodeData,
            qrCodeImage: null,
            verificationUrl: `https://impots.gouv.cd/verify/${invoice.reference}`
          },
          createdAt: normalizedAt,
          updatedAt: normalizedAt
        },
        message: credentials.environment === 'Test' 
          ? 'Facture normalisee (MODE TEST)' 
          : 'Facture normalisee avec succes'
      });

    } else {
      // Store failed attempt
      await db.query(
        `INSERT INTO normalized_invoices (
          id, tenant_id, invoice_id, mef, nim, dgi_code, signature, qr_code, 
          status, error_message, error_code, created_at, updated_at
        ) VALUES (?, ?, ?, '', '', '', '', '', 'FAILED', ?, ?, NOW(), NOW())
        ON DUPLICATE KEY UPDATE 
          status = 'FAILED', error_message = VALUES(error_message),
          error_code = VALUES(error_code), updated_at = NOW()`,
        [normalizedId, tenantId, invoiceId, dgiResult.error.message, dgiResult.error.code]
      );

      await db.query('UPDATE invoices SET dgi_status = ? WHERE id = ?', ['FAILED', invoiceId]);

      res.status(502).json({
        success: false,
        message: dgiResult.error.message,
        error: dgiResult.error
      });
    }

  } catch (error) {
    console.error('[DGI] Erreur:', error);
    next(error);
  }
};

// Get normalized invoice status
exports.getNormalizedInvoiceStatus = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const tenantId = req.tenantId;

    const normalized = await db.query(
      'SELECT * FROM normalized_invoices WHERE invoice_id = ? AND tenant_id = ? LIMIT 1',
      [invoiceId, tenantId || null]
    );

    if (!normalized || normalized.length === 0) {
      return res.status(404).json({ success: false, message: 'Not found' });
    }

    // Map DB status to frontend enum
    const n = normalized[0];
    const statusMap = {
      'NORMALIZING': 'NORMALIZING',
      'NORMALIZED': 'NORMALIZED',
      'FAILED': 'NORMALIZATION_FAILED',
      'CANCELLED': 'NOT_NORMALIZED'
    };

    res.json({ 
      success: true, 
      data: {
        id: n.id,
        invoiceId: n.invoice_id,
        tenantId: n.tenant_id,
        status: statusMap[n.status] || n.status,
        mef: n.mef,
        nim: n.nim,
        dgiReference: n.dgi_code,
        signature: n.signature,
        qrCode: n.qr_code,
        normalizedAt: n.normalized_at,
        errorMessage: n.error_message,
        errorCode: n.error_code,
        createdAt: n.created_at,
        updatedAt: n.updated_at
      }
    });
  } catch (error) {
    next(error);
  }
};

// List normalized invoices
exports.listNormalizedInvoices = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const status = req.query.status;
    
    let sql = `
      SELECT ni.*, i.reference as invoice_reference, i.total as invoice_total, i.currency as invoice_currency
      FROM normalized_invoices ni
      LEFT JOIN invoices i ON ni.invoice_id = i.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND ni.tenant_id = ?';
      params.push(tenantId);
    }

    if (status) {
      sql += ' AND ni.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY ni.created_at DESC';

    const normalized = await db.query(sql, params);
    
    // Map DB status to frontend NormalizedInvoiceStatus enum values
    const mapStatus = (dbStatus) => {
      const statusMap = {
        'NORMALIZING': 'NORMALIZING',
        'NORMALIZED': 'NORMALIZED',
        'FAILED': 'NORMALIZATION_FAILED',
        'CANCELLED': 'NOT_NORMALIZED'
      };
      return statusMap[dbStatus] || dbStatus;
    };

    const transformedData = (normalized || []).map(n => ({
      id: n.id,
      invoiceId: n.invoice_id,
      tenantId: n.tenant_id,
      status: mapStatus(n.status),
      dgiReference: n.dgi_code,
      dgiValidationDate: n.normalized_at,
      normalizedAt: n.normalized_at,
      normalizationAttempts: 1,
      dgiSignature: {
        signatureValue: n.signature,
        signatureDate: n.normalized_at,
        signatureReference: n.dgi_code,
        certificateNumber: n.mef,
        fiscalYear: new Date(n.created_at).getFullYear().toString()
      },
      dgiQRCode: {
        qrCodeData: n.qr_code,
        qrCodeImage: null,
        verificationUrl: `https://impots.gouv.cd/verify/${n.invoice_reference || n.invoice_id}`
      },
      errorMessage: n.error_message,
      errorCode: n.error_code,
      createdAt: n.created_at,
      updatedAt: n.updated_at
    }));
    
    res.json({ success: true, data: transformedData });
  } catch (error) {
    next(error);
  }
};

// Cancel normalized invoice
exports.cancelNormalizedInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const tenantId = req.tenantId;

    if (!reason) {
      return res.status(400).json({ success: false, message: 'Raison requise' });
    }

    const normalized = await db.query('SELECT * FROM normalized_invoices WHERE id = ? LIMIT 1', [id]);
    if (!normalized || normalized.length === 0) {
      return res.status(404).json({ success: false, message: 'Not found' });
    }

    if (tenantId && normalized[0].tenant_id !== tenantId) {
      return res.status(403).json({ success: false, message: 'Acces refuse' });
    }

    await db.query(
      `UPDATE normalized_invoices SET status = 'CANCELLED', error_message = ? WHERE id = ?`,
      [`Annulee: ${reason}`, id]
    );

    await db.query('UPDATE invoices SET dgi_status = ? WHERE id = ?', ['CANCELLED', normalized[0].invoice_id]);

    const updated = await db.query('SELECT * FROM normalized_invoices WHERE id = ?', [id]);
    res.json({ success: true, data: updated[0], message: 'Facture annulee' });
  } catch (error) {
    next(error);
  }
};
