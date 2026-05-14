const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List invoices (optionally filter by tenant via query ?tenantId=...)
exports.listInvoices = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const status = req.query.status;
    const type = req.query.type;
    
    // JOIN with users to resolve created_by name
    let sql = `
      SELECT 
        i.*,
        u.name as creator_name,
        u.email as creator_email
      FROM invoices i
      LEFT JOIN users u ON i.created_by = u.id
      WHERE 1=1
    `;
    const params = [];
    
    if (tenantId) {
      sql += ' AND i.tenant_id = ?';
      params.push(tenantId);
    }

    if (status) {
      sql += ' AND i.status = ?';
      params.push(status);
    }

    if (type) {
      sql += ' AND i.type = ?';
      params.push(type);
    }

    sql += ' ORDER BY i.date DESC, i.created_at DESC LIMIT ? OFFSET ?';
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    params.push(limit, offset);

    const invoices = await db.query(sql, params);
    
    // Transform created_by from UUID to name
    invoices.forEach(inv => {
      inv.createdBy = inv.creator_name || inv.creator_email || inv.created_by;
      // Clean up temporary fields
      delete inv.creator_name;
      delete inv.creator_email;
      
      // Transform payment_method to camelCase
      if (inv.payment_method) {
        inv.paymentMethod = inv.payment_method;
        delete inv.payment_method;
      }

      // Transform tax_rate / tax_amount to camelCase
      if (inv.tax_rate !== undefined) {
        inv.taxRate = Number(inv.tax_rate);
        delete inv.tax_rate;
      }
      if (inv.tax_amount !== undefined) {
        inv.taxAmount = Number(inv.tax_amount);
        delete inv.tax_amount;
      }

      // Transform discount fields (snake_case → camelCase)
      if (inv.discount_type !== undefined) {
        inv.discountType = inv.discount_type;
        delete inv.discount_type;
      }
      if (inv.discount_value !== undefined) {
        inv.discountValue = Number(inv.discount_value);
        delete inv.discount_value;
      }
      if (inv.discount_amount !== undefined) {
        inv.discountAmount = Number(inv.discount_amount);
        delete inv.discount_amount;
      }

      // Transform DGI normalization fields (snake_case → camelCase)
      if (inv.dgi_reference !== undefined) {
        inv.dgiReference = inv.dgi_reference;
        delete inv.dgi_reference;
      }
      if (inv.dgi_status !== undefined) {
        inv.dgiStatus = inv.dgi_status;
        delete inv.dgi_status;
      }
      
      // Parse approval_history JSON (MariaDB might return string or object)
      if (inv.approval_history) {
        if (typeof inv.approval_history === 'string') {
          try {
            inv.approvalHistory = JSON.parse(inv.approval_history);
          } catch (e) {
            inv.approvalHistory = [];
          }
        } else if (Array.isArray(inv.approval_history)) {
          // Already an array (MariaDB auto-parsed JSON)
          inv.approvalHistory = inv.approval_history;
        } else if (typeof inv.approval_history === 'object') {
          // Already an object, wrap in array if needed
          inv.approvalHistory = [inv.approval_history];
        } else {
          inv.approvalHistory = [];
        }
      } else {
        inv.approvalHistory = [];
      }
      delete inv.approval_history; // Remove snake_case version
      
      // Parse history JSON (MariaDB might return string or object)
      if (inv.history) {
        if (typeof inv.history === 'string') {
          try {
            inv.history = JSON.parse(inv.history);
          } catch (e) {
            inv.history = [];
          }
        } else if (!Array.isArray(inv.history)) {
          inv.history = [];
        }
      } else {
        inv.history = [];
      }
    });
    
    // Load items and approval history for each invoice
    for (let invoice of invoices) {
      const items = await db.query(
        `SELECT ii.*, p.name as product_name 
         FROM invoice_items ii
         LEFT JOIN products p ON ii.product_id = p.id
         WHERE ii.invoice_id = ?
         ORDER BY ii.position ASC, ii.created_at ASC`,
        [invoice.id]
      );
      // Transform items to camelCase
      invoice.items = items.map(item => ({
        id: item.id,
        invoiceId: item.invoice_id,
        productId: item.product_id,
        productName: item.description || item.product_name,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit || 'pcs',
        unitPrice: item.unit_price,
        taxRate: item.tax_rate,
        taxAmount: (parseFloat(item.unit_price) * parseFloat(item.quantity) * parseFloat(item.tax_rate || 0) / 100).toFixed(2),
        total: item.line_total
      }));
      
      // Load approval history from approval_history table
      const approvalHistoryRecords = await db.query(
        `SELECT 
          level,
          approved_by as approvedBy,
          approved_by_id as approvedById,
          approved_at as approvedAt
        FROM approval_history 
        WHERE invoice_id = ? 
        ORDER BY level ASC`,
        [invoice.id]
      );
      invoice.approvalHistory = approvalHistoryRecords || [];
    }
    
    return res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
};

exports.getInvoiceById = async (req, res, next) => {
  try {
    const id = req.params.id;
    
    // JOIN with users to resolve created_by name
    const invoice = await db.query(`
      SELECT 
        i.*,
        u.name as creator_name,
        u.email as creator_email
      FROM invoices i
      LEFT JOIN users u ON i.created_by = u.id
      WHERE i.id = ?
      LIMIT 1
    `, [id]);
    
    if (!invoice || invoice.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    // Validate tenant access
    if (req.tenantId && invoice[0].tenant_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    // Transform created_by from UUID to name
    invoice[0].createdBy = invoice[0].creator_name || invoice[0].creator_email || invoice[0].created_by;
    delete invoice[0].creator_name;
    delete invoice[0].creator_email;
    
    // Transform payment_method to camelCase
    if (invoice[0].payment_method) {
      invoice[0].paymentMethod = invoice[0].payment_method;
      delete invoice[0].payment_method;
    }

    // Transform DGI normalization fields (snake_case → camelCase)
    if (invoice[0].dgi_reference !== undefined) {
      invoice[0].dgiReference = invoice[0].dgi_reference;
      delete invoice[0].dgi_reference;
    }
    if (invoice[0].dgi_status !== undefined) {
      invoice[0].dgiStatus = invoice[0].dgi_status;
      delete invoice[0].dgi_status;
    }

    // Transform tax_rate / tax_amount & discount fields (snake_case → camelCase)
    if (invoice[0].tax_rate !== undefined) {
      invoice[0].taxRate = Number(invoice[0].tax_rate);
      delete invoice[0].tax_rate;
    }
    if (invoice[0].tax_amount !== undefined) {
      invoice[0].taxAmount = Number(invoice[0].tax_amount);
      delete invoice[0].tax_amount;
    }
    if (invoice[0].discount_type !== undefined) {
      invoice[0].discountType = invoice[0].discount_type;
      delete invoice[0].discount_type;
    }
    if (invoice[0].discount_value !== undefined) {
      invoice[0].discountValue = Number(invoice[0].discount_value);
      delete invoice[0].discount_value;
    }
    if (invoice[0].discount_amount !== undefined) {
      invoice[0].discountAmount = Number(invoice[0].discount_amount);
      delete invoice[0].discount_amount;
    }

    // Fetch approval history from approval_history table
    const approvalHistoryRecords = await db.query(
      `SELECT 
        level,
        approved_by as approvedBy,
        approved_by_id as approvedById,
        approved_at as approvedAt
      FROM approval_history 
      WHERE invoice_id = ? 
      ORDER BY level ASC`,
      [id]
    );
    invoice[0].approvalHistory = approvalHistoryRecords || [];

    // Parse history JSON
    if (invoice[0].history) {
      if (typeof invoice[0].history === 'string') {
        try {
          invoice[0].history = JSON.parse(invoice[0].history);
        } catch (e) {
          invoice[0].history = [];
        }
      } else if (!Array.isArray(invoice[0].history)) {
        invoice[0].history = [];
      }
    } else {
      invoice[0].history = [];
    }

    // Fetch invoice items
    const items = await db.query(
      `SELECT ii.*, p.name as product_name 
       FROM invoice_items ii
       LEFT JOIN products p ON ii.product_id = p.id
       WHERE ii.invoice_id = ?
       ORDER BY ii.position ASC, ii.created_at ASC`,
      [id]
    );
    // Transform items to camelCase
    const transformedItems = items.map(item => ({
      id: item.id,
      invoiceId: item.invoice_id,
      productId: item.product_id,
      productName: item.description || item.product_name,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit || 'pcs',
      unitPrice: item.unit_price,
      taxRate: item.tax_rate,
      taxAmount: (parseFloat(item.unit_price) * parseFloat(item.quantity) * parseFloat(item.tax_rate || 0) / 100).toFixed(2),
      total: item.line_total
    }));
    return res.json({ success: true, data: { ...invoice[0], items: transformedItems } });
  } catch (error) {
    next(error);
  }
};

exports.createInvoice = async (req, res, next) => {
  try {
    const payload = req.body;
    const id = uuidv4();
    // Prefer tenantId from authenticated JWT, fallback to payload
    const tenantId = req.user?.tenantId || payload.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'tenant_id manquant : votre compte n\'est associé à aucun tenant. Connectez-vous avec un utilisateur de tenant pour créer une facture.'
      });
    }

    const {
      reference, type, status, partnerId, partnerName, date, dueDate,
      currency, subtotal, taxRate, taxAmount, total, notes, paymentMethod,
      discountType, discountValue, discountAmount
    } = payload;

    await db.query(
      `INSERT INTO invoices (id, tenant_id, reference, type, status, partner_id, partner_name, date, due_date, currency, subtotal, tax_rate, tax_amount, discount_type, discount_value, discount_amount, total, notes, payment_method, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, tenantId, reference, type, status || 'DRAFT', partnerId, partnerName, date, dueDate || null, currency, subtotal || 0, taxRate || 0, taxAmount || 0, discountType || null, discountValue || 0, discountAmount || 0, total || 0, notes || null, paymentMethod || null, payload.createdBy || null]
    );

    // Insert items if any
    if (Array.isArray(payload.items) && payload.items.length > 0) {
      const insertItemSql = `INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit, unit_price, tax_rate, line_total, position, created_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`;
      for (let idx = 0; idx < payload.items.length; idx++) {
        const it = payload.items[idx];
        await db.query(insertItemSql, [uuidv4(), id, it.productId || null, it.productName || it.description || '', it.quantity || 1, it.unit || 'pcs', it.unitPrice || 0, it.taxRate || 0, it.total || 0, idx]);
      }
    }

    const created = await db.query('SELECT * FROM invoices WHERE id = ?', [id]);
    const createdItems = await db.query('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC, created_at ASC', [id]);
    
    // Parse approval_history JSON for response
    if (created[0].approval_history) {
      if (typeof created[0].approval_history === 'string') {
        try {
          created[0].approvalHistory = JSON.parse(created[0].approval_history);
        } catch (e) {
          created[0].approvalHistory = [];
        }
      } else if (Array.isArray(created[0].approval_history)) {
        created[0].approvalHistory = created[0].approval_history;
      } else {
        created[0].approvalHistory = [];
      }
    } else {
      created[0].approvalHistory = [];
    }
    delete created[0].approval_history;

    // Parse history JSON for response
    if (created[0].history) {
      if (typeof created[0].history === 'string') {
        try {
          created[0].history = JSON.parse(created[0].history);
        } catch (e) {
          created[0].history = [];
        }
      } else if (!Array.isArray(created[0].history)) {
        created[0].history = [];
      }
    } else {
      created[0].history = [];
    }
    
    return res.status(201).json({ success: true, data: { ...created[0], items: createdItems } });
  } catch (error) {
    next(error);
  }
};

// Helper: Create approval notifications when invoice status changes to PENDING_APPROVAL
const createApprovalNotifications = async (invoice) => {
  try {
    // Find applicable workflow rules
    const rules = await db.query(
      'SELECT * FROM workflow_rules WHERE tenant_id = ? AND entity_type = ? AND is_active = TRUE',
      [invoice.tenant_id, 'INVOICE']
    );

    if (rules.length === 0) {
      console.log(`No workflow rules found for tenant ${invoice.tenant_id}`);
      return;
    }

    const rule = rules[0];
    let approvers = [];
    
    try {
      approvers = typeof rule.approvers === 'string' ? JSON.parse(rule.approvers) : rule.approvers;
    } catch (e) {
      console.error('Failed to parse approvers:', e);
      return;
    }

    // Create notification for each approver
    for (const approverId of approvers) {
      const [approver] = await db.query('SELECT * FROM users WHERE id = ?', [approverId]);
      
      if (!approver) continue;

      const notifId = uuidv4();
      await db.query(
        `INSERT INTO approval_notifications (
          id, tenant_id, invoice_id, invoice_reference, invoice_type,
          partner_name, amount, currency, submitted_by, submitted_at,
          message, assigned_to_user_id, assigned_to_role, workflow_rule_id, is_read
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, FALSE)`,
        [
          notifId,
          invoice.tenant_id,
          invoice.id,
          invoice.reference,
          invoice.type || 'INVOICE',
          invoice.partner_name,
          invoice.total,
          invoice.currency,
          'System',
          `Nouvelle facture ${invoice.reference} à approuver (${invoice.total} ${invoice.currency})`,
          approverId,
          approver.role,
          rule.id
        ]
      );
      
      console.log(`✅ Notification created for ${approver.name} (${approver.email})`);
    }
  } catch (error) {
    console.error('Error creating approval notifications:', error);
  }
};

// Update invoice
exports.updateInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { 
      reference, draftReference, type, status, partnerId, partnerName, date, dueDate, 
      currency, subtotal, taxRate, taxAmount, total, notes, items, paymentMethod,
      approvalHistory, currentApprovalLevel, history,
      externalReference, proformaReference, approvedBy, approvedAt,
      discountType, discountValue, discountAmount
    } = req.body;

    // Check if invoice exists and validate tenant access
    const existing = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Track if status changed to PENDING_APPROVAL
    const statusChanged = status && status !== existing[0].status;
    const nowPendingApproval = status === 'PENDING_APPROVAL';
    const nowValidated = status === 'VALIDATED' && existing[0].status !== 'VALIDATED';

    // 🔄 Use draftReference from request, or keep existing one
    const finalDraftReference = draftReference !== undefined ? draftReference : existing[0].draft_reference;

    // Prepare approval_history JSON (preserve existing if not provided)
    const ensureJsonString = (val) => {
      if (val === null || val === undefined) return null;
      if (typeof val === 'string') return val;
      return JSON.stringify(val);
    };
    const approvalHistoryJson = approvalHistory !== undefined 
      ? JSON.stringify(approvalHistory) 
      : ensureJsonString(existing[0].approval_history);
    
    // Prepare history JSON (preserve existing if not provided)
    const historyJson = history !== undefined 
      ? JSON.stringify(history) 
      : ensureJsonString(existing[0].history);

    // Update invoice
    await db.query(
      `UPDATE invoices 
       SET reference = ?, draft_reference = ?, type = ?, status = ?, partner_id = ?, partner_name = ?, 
           date = ?, due_date = ?, currency = ?, subtotal = ?, tax_rate = ?, tax_amount = ?,
           discount_type = ?, discount_value = ?, discount_amount = ?, total = ?, notes = ?,
           external_reference = ?, current_approval_level = ?, approval_history = ?, history = ?, payment_method = ?
       WHERE id = ?`,
      [
        reference || existing[0].reference,
        finalDraftReference,
        type || existing[0].type,
        status || existing[0].status,
        partnerId !== undefined ? partnerId : existing[0].partner_id,
        partnerName !== undefined ? partnerName : existing[0].partner_name,
        date || existing[0].date,
        dueDate !== undefined ? dueDate : existing[0].due_date,
        currency || existing[0].currency,
        subtotal !== undefined ? subtotal : existing[0].subtotal,
        taxRate !== undefined ? taxRate : existing[0].tax_rate,
        taxAmount !== undefined ? taxAmount : existing[0].tax_amount,
        discountType !== undefined ? discountType : existing[0].discount_type,
        discountValue !== undefined ? discountValue : existing[0].discount_value,
        discountAmount !== undefined ? discountAmount : existing[0].discount_amount,
        total !== undefined ? total : existing[0].total,
        notes !== undefined ? notes : existing[0].notes,
        externalReference !== undefined ? externalReference : existing[0].external_reference,
        currentApprovalLevel !== undefined ? currentApprovalLevel : existing[0].current_approval_level,
        approvalHistoryJson,
        historyJson,
        paymentMethod !== undefined ? paymentMethod : existing[0].payment_method,
        id
      ]
    );

    // If status changed to PENDING_APPROVAL, log it (notification is created by frontend)
    if (statusChanged && nowPendingApproval) {
      console.log(`📋 Invoice ${reference || existing[0].reference} submitted for approval`);
    }

    // Update items if provided
    if (items && Array.isArray(items)) {
      // Delete existing items
      await db.query('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);
      
      // Insert new items
      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        const itemId = uuidv4();
        await db.query(
          `INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit, unit_price, tax_rate, line_total, position) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [itemId, id, item.productId || null, item.productName || item.description || '', item.quantity || 1, item.unit || 'pcs', item.unitPrice || 0, item.taxRate || 0, item.total || item.lineTotal || 0, idx]
        );
      }
    }

    const updated = await db.query('SELECT * FROM invoices WHERE id = ?', [id]);
    const updatedItems = await db.query('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC, created_at ASC', [id]);
    
    // Parse approval_history JSON for response
    if (updated[0].approval_history) {
      if (typeof updated[0].approval_history === 'string') {
        try {
          updated[0].approvalHistory = JSON.parse(updated[0].approval_history);
        } catch (e) {
          updated[0].approvalHistory = [];
        }
      } else if (Array.isArray(updated[0].approval_history)) {
        updated[0].approvalHistory = updated[0].approval_history;
      } else if (typeof updated[0].approval_history === 'object') {
        updated[0].approvalHistory = [updated[0].approval_history];
      } else {
        updated[0].approvalHistory = [];
      }
    } else {
      updated[0].approvalHistory = [];
    }
    delete updated[0].approval_history; // Remove snake_case version
    
    // Parse history JSON for response
    if (updated[0].history) {
      if (typeof updated[0].history === 'string') {
        try {
          updated[0].history = JSON.parse(updated[0].history);
        } catch (e) {
          updated[0].history = [];
        }
      } else if (!Array.isArray(updated[0].history)) {
        updated[0].history = [];
      }
    } else {
      updated[0].history = [];
    }
    
    // 🚚 AUTO-CREATE DELIVERY NOTE when invoice is VALIDATED (for INVOICE and ORDER types)
    const effectiveType = type || existing[0].type;
    console.log(`📋 Invoice update: status=${status}, existing_status=${existing[0].status}, nowValidated=${nowValidated}, type=${effectiveType}`);
    if (nowValidated && (effectiveType === 'INVOICE' || effectiveType === 'ORDER')) {
      console.log(`🚚 Triggering auto-creation of delivery note for invoice ${updated[0].reference}`);
      await createDeliveryNoteForInvoice(updated[0], updatedItems);

      // 📦 AUTO-DEDUCT INVENTORY
      try {
        await deductInventoryForInvoice(updated[0], req.user?.id);
      } catch (invError) {
        console.error('⚠️ [INVENTORY] Error deducting inventory (non-blocking):', invError.message);
      }
    }
    
    return res.json({
      success: true,
      data: { ...updated[0], items: updatedItems }
    });
  } catch (error) {
    next(error);
  }
};

// Helper: Auto-create delivery note when invoice is validated
const createDeliveryNoteForInvoice = async (invoice, invoiceItems) => {
  try {
    // Check if delivery note already exists for this invoice
    const existing = await db.query(
      'SELECT * FROM delivery_notes WHERE invoice_id = ? LIMIT 1',
      [invoice.id]
    );
    
    if (existing && existing.length > 0) {
      console.log(`✓ Delivery note already exists for invoice ${invoice.reference}`);
      return;
    }

    // Get partner information for delivery address
    const partners = await db.query(
      'SELECT * FROM partners WHERE id = ? LIMIT 1',
      [invoice.partner_id]
    );
    
    const partner = partners && partners.length > 0 ? partners[0] : null;
    const deliveryAddress = partner?.address || 'Address to be confirmed';
    
    // Generate delivery note reference
    const reference = `DN-${Date.now()}`;
    
    // Calculate delivery date (today + 2 days)
    const deliveryDate = new Date();
    deliveryDate.setDate(deliveryDate.getDate() + 2);
    const deliveryDateStr = deliveryDate.toISOString().split('T')[0];
    
    // Create delivery note
    const deliveryNoteId = uuidv4();
    await db.query(
      `INSERT INTO delivery_notes (
        id, tenant_id, invoice_id, partner_id, reference, delivery_date, delivery_address, 
        status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        deliveryNoteId,
        invoice.tenant_id,
        invoice.id,
        invoice.partner_id,
        reference,
        deliveryDateStr,
        deliveryAddress,
        'PENDING',
        `Auto-generated delivery note for invoice ${invoice.reference}`
      ]
    );
    
    // Copy invoice items to delivery note items
    if (invoiceItems && invoiceItems.length > 0) {
      for (const item of invoiceItems) {
        const itemId = uuidv4();
        await db.query(
          `INSERT INTO delivery_note_items (id, delivery_note_id, product_id, description, quantity) 
           VALUES (?, ?, ?, ?, ?)`,
          [itemId, deliveryNoteId, item.product_id, item.description, item.quantity]
        );
      }
    }
    
    console.log(`✅ Auto-created delivery note ${reference} for invoice ${invoice.reference}`);
  } catch (error) {
    console.error('Error creating delivery note:', error);
    // Don't throw - this is a non-critical operation
  }
};

// Delete invoice
exports.deleteInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if invoice exists and validate tenant access
    const existing = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // 🔒 Legal/fiscal guard: only DRAFT invoices can be physically deleted.
    // Any validated, paid, cancelled or DGI-declared invoice must be preserved
    // and cancelled via VOID (impayée) or CREDIT NOTE (avoir).
    const inv = existing[0];
    if (inv.status !== 'DRAFT') {
      return res.status(409).json({
        success: false,
        code: 'DELETE_FORBIDDEN',
        message: "Une facture déjà validée ne peut pas être supprimée. Utilisez l'annulation (VOID) ou l'avoir (note de crédit).",
        status: inv.status,
        dgiStatus: inv.dgi_status || null,
      });
    }
    if (inv.dgi_status === 'NORMALIZED') {
      return res.status(409).json({
        success: false,
        code: 'DELETE_FORBIDDEN_DGI',
        message: "Cette facture est déclarée à la DGI — suppression impossible. Émettez un avoir.",
      });
    }

    // Delete invoice items first
    await db.query('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);
    
    // Delete invoice
    await db.query('DELETE FROM invoices WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Invoice deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// ❌ VOID INVOICE — for unpaid, non-DGI invoices
// Marks invoice CANCELLED, keeps full audit trail, reverses inventory
// if it had been previously deducted (on VALIDATED).
// ============================================================
exports.voidInvoice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};
    const userId = req.user?.id || null;
    const userName = req.user?.name || req.user?.email || 'System';

    if (!reason || String(reason).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: "Un motif d'annulation est requis (min. 3 caractères)."
      });
    }

    const rows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const inv = rows[0];

    if (req.tenantId && inv.tenant_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    // Guards: cannot void if already cancelled, already paid, or DGI-declared
    if (inv.status === 'CANCELLED') {
      return res.status(409).json({ success: false, message: 'Cette facture est déjà annulée.' });
    }
    if (inv.status === 'PAID') {
      return res.status(409).json({
        success: false,
        code: 'PAID_REQUIRES_CREDIT_NOTE',
        message: 'Cette facture est déjà payée. Émettez une note de crédit (avoir).'
      });
    }
    if (inv.dgi_status === 'NORMALIZED') {
      return res.status(409).json({
        success: false,
        code: 'DGI_REQUIRES_CREDIT_NOTE',
        message: 'Cette facture est déclarée à la DGI. Émettez une note de crédit (avoir).'
      });
    }

    // Parse existing history
    let history = [];
    try {
      history = inv.history
        ? (typeof inv.history === 'string' ? JSON.parse(inv.history) : inv.history)
        : [];
      if (!Array.isArray(history)) history = [];
    } catch (e) { history = []; }

    history.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      action: 'CANCELLED',
      userName,
      userRole: req.user?.role || null,
      details: `Facture annulée (VOID). Motif : ${reason}`,
    });

    // Mark as CANCELLED and record void metadata
    await db.query(
      `UPDATE invoices
         SET status = 'CANCELLED',
             voided_at = NOW(),
             void_reason = ?,
             voided_by = ?,
             history = ?
       WHERE id = ?`,
      [reason, userId, JSON.stringify(history), id]
    );

    // If the invoice was VALIDATED, stock had been deducted — reverse it.
    if (inv.status === 'VALIDATED' && (inv.type === 'INVOICE' || inv.type === 'ORDER')) {
      try {
        const items = await db.query(
          'SELECT product_id, description, quantity, unit_price FROM invoice_items WHERE invoice_id = ? AND product_id IS NOT NULL',
          [id]
        );
        for (const item of items) {
          const qty = Math.abs(parseFloat(item.quantity) || 0);
          if (qty <= 0) continue;
          await db.query(
            `INSERT INTO inventory_movements
             (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, unit_cost, created_by)
             VALUES (?, ?, ?, 'IN', ?, ?, ?, 'INVOICE_VOID', ?, ?, ?)`,
            [uuidv4(), inv.tenant_id, item.product_id, qty, inv.reference,
             `Annulation facture ${inv.reference}`, id, item.unit_price || null, userId]
          );
          await db.query(
            'UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND tenant_id = ?',
            [qty, item.product_id, inv.tenant_id]
          );
        }
        console.log(`✅ [VOID] Inventory restored for invoice ${inv.reference}`);
      } catch (invErr) {
        console.error('⚠️ [VOID] Failed to restore inventory:', invErr.message);
      }
    }

    const updated = await db.query('SELECT * FROM invoices WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Facture annulée avec succès.', data: updated[0] });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// 🧾 CREATE CREDIT NOTE (AVOIR) — for paid / DGI-declared invoices
// Creates a new CREDIT_NOTE invoice that mirrors the original (negative
// amounts), links both documents, and marks the original CANCELLED.
// ============================================================
exports.createCreditNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason, items: overrideItems } = req.body || {};
    const userId = req.user?.id || null;
    const userName = req.user?.name || req.user?.email || 'System';

    if (!reason || String(reason).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: "Un motif est requis pour émettre un avoir (min. 3 caractères)."
      });
    }

    const rows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const orig = rows[0];

    if (req.tenantId && orig.tenant_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (orig.type === 'CREDIT_NOTE') {
      return res.status(409).json({ success: false, message: "On ne peut pas émettre d'avoir sur un avoir." });
    }
    if (orig.status === 'CANCELLED') {
      return res.status(409).json({ success: false, message: 'Cette facture est déjà annulée.' });
    }
    if (orig.status === 'DRAFT') {
      return res.status(409).json({
        success: false,
        message: "Une facture en brouillon doit être supprimée ou annulée, pas créditée."
      });
    }

    // Prevent duplicate full credit notes
    const existingCN = await db.query(
      "SELECT id, reference FROM invoices WHERE credit_note_of = ? AND status != 'CANCELLED' LIMIT 1",
      [id]
    );
    if (existingCN.length > 0) {
      return res.status(409).json({
        success: false,
        message: `Un avoir existe déjà pour cette facture (${existingCN[0].reference}).`
      });
    }

    // Generate credit-note reference from document_settings (atomic via UPDATE)
    const settingsRows = await db.query(
      'SELECT credit_note_prefix, credit_note_counter FROM document_settings WHERE tenant_id = ? LIMIT 1',
      [orig.tenant_id]
    );
    let prefix = 'AV-';
    let counter = 1;
    if (settingsRows && settingsRows.length > 0) {
      prefix = settingsRows[0].credit_note_prefix || 'AV-';
      counter = Number(settingsRows[0].credit_note_counter) || 1;
      await db.query(
        'UPDATE document_settings SET credit_note_counter = credit_note_counter + 1 WHERE tenant_id = ?',
        [orig.tenant_id]
      );
    }
    const year = new Date().getFullYear();
    const cnReference = `${prefix}${year}-${String(counter).padStart(5, '0')}`;

    // Load original items if caller did not provide an override (partial credit)
    const origItems = await db.query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC, created_at ASC',
      [id]
    );
    const sourceItems = Array.isArray(overrideItems) && overrideItems.length > 0
      ? overrideItems
      : origItems.map(it => ({
          productId: it.product_id,
          description: it.description,
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.unit_price,
          taxRate: it.tax_rate,
          total: it.line_total,
        }));

    // Build credit-note totals (negative mirror of original)
    const subtotal = -Math.abs(Number(orig.subtotal) || 0);
    const taxAmount = -Math.abs(Number(orig.tax_amount) || 0);
    const discountAmount = -Math.abs(Number(orig.discount_amount) || 0);
    const total = -Math.abs(Number(orig.total) || 0);

    const cnId = uuidv4();
    const today = new Date().toISOString().split('T')[0];

    const cnHistory = [{
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      action: 'CREATED',
      userName,
      userRole: req.user?.role || null,
      details: `Avoir émis sur facture ${orig.reference}. Motif : ${reason}`,
    }];

    await db.query(
      `INSERT INTO invoices (
        id, tenant_id, reference, type, status, partner_id, partner_name,
        date, due_date, currency, subtotal, tax_rate, tax_amount,
        discount_type, discount_value, discount_amount, total,
        notes, payment_method, credit_note_of, created_by, history
      ) VALUES (?, ?, ?, 'CREDIT_NOTE', 'VALIDATED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cnId, orig.tenant_id, cnReference,
        orig.partner_id, orig.partner_name,
        today, today,
        orig.currency,
        subtotal, orig.tax_rate || 0, taxAmount,
        orig.discount_type || null, orig.discount_value || 0, discountAmount,
        total,
        `Avoir sur facture ${orig.reference}. Motif : ${reason}`,
        orig.payment_method || null,
        id, // credit_note_of
        userId,
        JSON.stringify(cnHistory)
      ]
    );

    // Copy items with negative quantities
    for (let idx = 0; idx < sourceItems.length; idx++) {
      const it = sourceItems[idx];
      const qty = -Math.abs(Number(it.quantity) || 0);
      const lineTotal = -Math.abs(Number(it.total || it.lineTotal) || 0);
      await db.query(
        `INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit, unit_price, tax_rate, line_total, position, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [uuidv4(), cnId, it.productId || null, it.description || '', qty,
         it.unit || 'pcs', it.unitPrice || 0, it.taxRate || 0, lineTotal, idx]
      );
    }

    // Link + cancel original
    let origHistory = [];
    try {
      origHistory = orig.history
        ? (typeof orig.history === 'string' ? JSON.parse(orig.history) : orig.history)
        : [];
      if (!Array.isArray(origHistory)) origHistory = [];
    } catch (e) { origHistory = []; }
    origHistory.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      action: 'CANCELLED',
      userName,
      userRole: req.user?.role || null,
      details: `Annulée par émission de l'avoir ${cnReference}. Motif : ${reason}`,
    });

    await db.query(
      `UPDATE invoices
         SET status = 'CANCELLED',
             cancelled_by_credit_note_id = ?,
             voided_at = NOW(),
             void_reason = ?,
             voided_by = ?,
             history = ?
       WHERE id = ?`,
      [cnId, reason, userId, JSON.stringify(origHistory), id]
    );

    // Restore inventory if original had deducted stock (VALIDATED or PAID
    // invoices of type INVOICE/ORDER)
    if ((orig.status === 'VALIDATED' || orig.status === 'PAID')
        && (orig.type === 'INVOICE' || orig.type === 'ORDER')) {
      try {
        for (const item of origItems.filter(i => i.product_id)) {
          const qty = Math.abs(parseFloat(item.quantity) || 0);
          if (qty <= 0) continue;
          await db.query(
            `INSERT INTO inventory_movements
             (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, unit_cost, created_by)
             VALUES (?, ?, ?, 'IN', ?, ?, ?, 'CREDIT_NOTE', ?, ?, ?)`,
            [uuidv4(), orig.tenant_id, item.product_id, qty, cnReference,
             `Avoir ${cnReference} sur facture ${orig.reference}`, cnId,
             item.unit_price || null, userId]
          );
          await db.query(
            'UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ? AND tenant_id = ?',
            [qty, item.product_id, orig.tenant_id]
          );
        }
        console.log(`✅ [CREDIT_NOTE] Inventory restored via ${cnReference}`);
      } catch (invErr) {
        console.error('⚠️ [CREDIT_NOTE] Inventory restore failed:', invErr.message);
      }
    }

    // 🏛 DGI sync: if the original was declared to DGI, mark its normalized
    // record as CANCELLED so reports reflect the cancellation. The credit note
    // itself remains a separate normalizable document (user can call
    // `dgi/invoices/:id/normalize` on the avoir).
    if (orig.dgi_status === 'NORMALIZED') {
      try {
        await db.query(
          `UPDATE normalized_invoices
             SET status = 'CANCELLED',
                 error_message = ?,
                 updated_at = NOW()
           WHERE invoice_id = ? AND tenant_id = ?`,
          [`Annulée par avoir ${cnReference}: ${reason}`, id, orig.tenant_id]
        );
        await db.query(
          `UPDATE invoices SET dgi_status = 'CANCELLED' WHERE id = ?`,
          [id]
        );
        console.log(`✅ [DGI] Normalized record marked CANCELLED for ${orig.reference}`);
      } catch (dgiErr) {
        console.error('⚠️ [DGI] Failed to sync cancellation:', dgiErr.message);
      }
    }

    const created = await db.query('SELECT * FROM invoices WHERE id = ?', [cnId]);
    const createdItems = await db.query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC',
      [cnId]
    );

    return res.status(201).json({
      success: true,
      message: `Avoir ${cnReference} créé avec succès.`,
      data: { ...created[0], items: createdItems }
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// 🧾 CREATE DEBIT NOTE (NOTE DE DÉBIT) — corrective re-invoicing
// After an invoice has been cancelled (typically via credit note), a debit
// note re-invoices the client with the corrected amounts/items. It forms the
// third leg of the standard correction trail: INVOICE + CREDIT_NOTE + DEBIT_NOTE.
// The debit note is a fully fledged VALIDATED invoice that:
//   • is numbered ND-YYYY-XXXXX via document_settings
//   • links to the original invoice (debit_note_of)
//   • marks the original with corrected_by_debit_note_id
//   • deducts stock normally (reference_type = 'DEBIT_NOTE')
//   • can be DGI-normalized like any invoice
// ============================================================
exports.createDebitNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason, items: overrideItems, date, dueDate, notes } = req.body || {};
    const userId = req.user?.id || null;
    const userName = req.user?.name || req.user?.email || 'System';

    if (!reason || String(reason).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: "Un motif est requis pour émettre une note de débit (min. 3 caractères)."
      });
    }
    if (!Array.isArray(overrideItems) || overrideItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Les articles corrigés sont requis pour émettre une note de débit."
      });
    }

    const rows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const orig = rows[0];

    if (req.tenantId && orig.tenant_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    // Guard rails
    if (orig.type === 'CREDIT_NOTE' || orig.type === 'DEBIT_NOTE') {
      return res.status(409).json({
        success: false,
        message: "Une note de débit ne peut être émise que sur une facture d'origine."
      });
    }
    if (orig.status === 'DRAFT') {
      return res.status(409).json({
        success: false,
        message: "Une facture en brouillon doit être corrigée directement, pas par note de débit."
      });
    }
    if (orig.corrected_by_debit_note_id) {
      const existing = await db.query(
        'SELECT reference FROM invoices WHERE id = ? LIMIT 1',
        [orig.corrected_by_debit_note_id]
      );
      return res.status(409).json({
        success: false,
        message: `Cette facture a déjà été corrigée par la note de débit ${existing[0]?.reference || ''}. Pour une nouvelle correction, émettez un avoir puis une nouvelle note de débit.`
      });
    }

    // Generate debit-note reference from document_settings (atomic increment)
    const settingsRows = await db.query(
      'SELECT debit_note_prefix, debit_note_counter FROM document_settings WHERE tenant_id = ? LIMIT 1',
      [orig.tenant_id]
    );
    let prefix = 'ND-';
    let counter = 1;
    if (settingsRows && settingsRows.length > 0) {
      prefix = settingsRows[0].debit_note_prefix || 'ND-';
      counter = Number(settingsRows[0].debit_note_counter) || 1;
      await db.query(
        'UPDATE document_settings SET debit_note_counter = debit_note_counter + 1 WHERE tenant_id = ?',
        [orig.tenant_id]
      );
    }
    const year = new Date().getFullYear();
    const dnReference = `${prefix}${year}-${String(counter).padStart(5, '0')}`;

    // Compute totals from provided items
    let subtotal = 0;
    let taxAmount = 0;
    for (const it of overrideItems) {
      const qty = Math.abs(Number(it.quantity) || 0);
      const unitPrice = Number(it.unitPrice) || 0;
      const line = qty * unitPrice;
      const taxRate = Number(it.taxRate) || 0;
      subtotal += line;
      taxAmount += line * (taxRate / 100);
    }
    const discountAmount = 0;
    const total = subtotal + taxAmount - discountAmount;

    const dnId = uuidv4();
    const today = date || new Date().toISOString().split('T')[0];
    const due = dueDate || today;

    const dnHistory = [{
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      action: 'CREATED',
      userName,
      userRole: req.user?.role || null,
      details: `Note de débit émise en correction de la facture ${orig.reference}. Motif : ${reason}`,
    }];

    const dnNotes = notes
      ? `${notes}\n\nCorrige la facture ${orig.reference}. Motif : ${reason}`
      : `Correction de la facture ${orig.reference}. Motif : ${reason}`;

    await db.query(
      `INSERT INTO invoices (
        id, tenant_id, reference, type, status, partner_id, partner_name,
        date, due_date, currency, subtotal, tax_rate, tax_amount,
        discount_type, discount_value, discount_amount, total,
        notes, payment_method, debit_note_of, created_by, history
      ) VALUES (?, ?, ?, 'DEBIT_NOTE', 'VALIDATED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dnId, orig.tenant_id, dnReference,
        orig.partner_id, orig.partner_name,
        today, due,
        orig.currency,
        subtotal, orig.tax_rate || 0, taxAmount,
        null, 0, discountAmount,
        total,
        dnNotes,
        orig.payment_method || null,
        id, // debit_note_of
        userId,
        JSON.stringify(dnHistory)
      ]
    );

    // Copy items (positive quantities, like a normal invoice)
    for (let idx = 0; idx < overrideItems.length; idx++) {
      const it = overrideItems[idx];
      const qty = Math.abs(Number(it.quantity) || 0);
      const unitPrice = Number(it.unitPrice) || 0;
      const taxRate = Number(it.taxRate) || 0;
      const lineTotal = qty * unitPrice * (1 + taxRate / 100);
      await db.query(
        `INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit, unit_price, tax_rate, line_total, position, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [uuidv4(), dnId, it.productId || null, it.description || '', qty,
         it.unit || 'pcs', unitPrice, taxRate, lineTotal, idx]
      );
    }

    // Link the original invoice to this debit note
    let origHistory = [];
    try {
      origHistory = orig.history
        ? (typeof orig.history === 'string' ? JSON.parse(orig.history) : orig.history)
        : [];
      if (!Array.isArray(origHistory)) origHistory = [];
    } catch (e) { origHistory = []; }
    origHistory.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      action: 'CORRECTED',
      userName,
      userRole: req.user?.role || null,
      details: `Corrigée par la note de débit ${dnReference}. Motif : ${reason}`,
    });

    await db.query(
      `UPDATE invoices
         SET corrected_by_debit_note_id = ?,
             history = ?
       WHERE id = ?`,
      [dnId, JSON.stringify(origHistory), id]
    );

    // Deduct inventory for stock items on the debit note (same behavior as a
    // regular validated invoice). Non-blocking on failure.
    try {
      for (let idx = 0; idx < overrideItems.length; idx++) {
        const it = overrideItems[idx];
        if (!it.productId) continue;
        const qty = Math.abs(Number(it.quantity) || 0);
        if (qty <= 0) continue;
        await db.query(
          `INSERT INTO inventory_movements
           (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, unit_cost, created_by)
           VALUES (?, ?, ?, 'OUT', ?, ?, ?, 'DEBIT_NOTE', ?, ?, ?)`,
          [uuidv4(), orig.tenant_id, it.productId, qty, dnReference,
           `Note de débit ${dnReference} (correction ${orig.reference})`, dnId,
           Number(it.unitPrice) || null, userId]
        );
        await db.query(
          'UPDATE products SET stock_quantity = GREATEST(stock_quantity - ?, 0) WHERE id = ? AND tenant_id = ?',
          [qty, it.productId, orig.tenant_id]
        );
      }
      console.log(`✅ [DEBIT_NOTE] Inventory deducted via ${dnReference}`);
    } catch (invErr) {
      console.error('⚠️ [DEBIT_NOTE] Inventory deduction failed:', invErr.message);
    }

    const created = await db.query('SELECT * FROM invoices WHERE id = ?', [dnId]);
    const createdItems = await db.query(
      'SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position ASC',
      [dnId]
    );

    return res.status(201).json({
      success: true,
      message: `Note de débit ${dnReference} créée avec succès.`,
      data: { ...created[0], items: createdItems }
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// 🔗 GET RELATED DOCUMENTS — returns the full correction trail for an invoice
// Given any invoice in a correction group (original, credit note, or debit
// note), returns the original invoice + its credit note + its debit note.
// ============================================================
exports.getRelatedDocuments = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const inv = rows[0];
    if (req.tenantId && inv.tenant_id !== req.tenantId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    // Resolve the "root" invoice id (the original)
    let rootId = inv.id;
    if (inv.type === 'CREDIT_NOTE' && inv.credit_note_of) rootId = inv.credit_note_of;
    if (inv.type === 'DEBIT_NOTE'  && inv.debit_note_of)  rootId = inv.debit_note_of;

    const originalRows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [rootId]);
    const original = originalRows[0] || null;

    const creditNote = original
      ? (await db.query(
          "SELECT * FROM invoices WHERE credit_note_of = ? AND type = 'CREDIT_NOTE' LIMIT 1",
          [rootId]
        ))[0] || null
      : null;

    const debitNote = original
      ? (await db.query(
          "SELECT * FROM invoices WHERE debit_note_of = ? AND type = 'DEBIT_NOTE' LIMIT 1",
          [rootId]
        ))[0] || null
      : null;

    return res.json({
      success: true,
      data: { original, creditNote, debitNote }
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================
// 📦 AUTO-DEDUCT INVENTORY when invoice is VALIDATED
// ============================================================
async function deductInventoryForInvoice(invoice, approvedByUserId) {
  try {
    const invoiceId = invoice.id;
    const tenantId = invoice.tenant_id;

    // Get all invoice items that have a product_id (stock items)
    const items = await db.query(
      'SELECT product_id, description, quantity, unit_price FROM invoice_items WHERE invoice_id = ? AND product_id IS NOT NULL',
      [invoiceId]
    );

    if (!items || items.length === 0) {
      console.log(`📦 [INVENTORY] No stock items found for invoice ${invoice.reference} — skipping deduction`);
      return;
    }

    console.log(`📦 [INVENTORY] Deducting stock for ${items.length} item(s) from invoice ${invoice.reference}`);

    for (const item of items) {
      const movementId = uuidv4();
      const qty = Math.abs(parseFloat(item.quantity) || 0);

      if (qty <= 0) continue;

      // Create OUT movement
      await db.query(
        `INSERT INTO inventory_movements 
         (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, unit_cost, created_by)
         VALUES (?, ?, ?, 'OUT', ?, ?, ?, 'INVOICE', ?, ?, ?)`,
        [
          movementId,
          tenantId,
          item.product_id,
          qty,
          invoice.reference,
          `Vente - Facture ${invoice.reference}`,
          invoiceId,
          item.unit_price || null,
          approvedByUserId || null
        ]
      );

      // Update product stock_quantity
      await db.query(
        'UPDATE products SET stock_quantity = GREATEST(stock_quantity - ?, 0) WHERE id = ? AND tenant_id = ?',
        [qty, item.product_id, tenantId]
      );

      console.log(`  📦 Product ${item.product_id}: -${qty} (${item.description || 'N/A'})`);
    }

    console.log(`✅ [INVENTORY] Stock deduction completed for invoice ${invoice.reference}`);
  } catch (error) {
    console.error(`❌ [INVENTORY] Failed to deduct stock for invoice ${invoice.reference}:`, error.message);
    throw error;
  }
}
