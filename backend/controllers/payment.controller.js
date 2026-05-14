const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List payments
exports.listPayments = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const invoiceId = req.query.invoiceId;
    const method = req.query.method;
    
    let sql = `
      SELECT 
        p.id,
        p.reference,
        p.invoice_id as invoiceId,
        i.reference as invoiceReference,
        i.partner_name as partnerName,
        i.type as invoiceType,
        p.payment_date as date,
        p.amount,
        i.currency,
        p.payment_method as method,
        p.notes as note,
        p.tenant_id as tenantId,
        p.created_at as createdAt,
        p.payment_history as paymentHistoryJson,
        i.total as invoiceTotal
      FROM payments p
      INNER JOIN invoices i ON p.invoice_id = i.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND p.tenant_id = ?';
      params.push(tenantId);
    }

    if (invoiceId) {
      sql += ' AND p.invoice_id = ?';
      params.push(invoiceId);
    }

    if (method) {
      sql += ' AND p.payment_method = ?';
      params.push(method);
    }

    sql += ' ORDER BY p.payment_date DESC, p.created_at DESC';

    const payments = await db.query(sql, params);
    
    // Transform each payment to match frontend expectations
    const transformedPayments = payments.map(p => {
      // Parse payment_history JSON
      let paymentHistory = [];
      if (p.paymentHistoryJson) {
        try {
          paymentHistory = typeof p.paymentHistoryJson === 'string' 
            ? JSON.parse(p.paymentHistoryJson)
            : p.paymentHistoryJson;
          if (!Array.isArray(paymentHistory)) paymentHistory = [];
        } catch (e) {
          console.error('Error parsing payment_history for payment', p.id, e);
        }
      }
      
      return {
        id: p.id,
        reference: p.reference,
        invoiceId: p.invoiceId,
        invoiceReference: p.invoiceReference,
        partnerName: p.partnerName,
        date: p.date,
        amount: parseFloat(p.amount),
        currency: p.currency,
        method: p.method,
        type: p.invoiceType === 'ORDER' ? 'OUTGOING' : 'INCOMING',
        status: p.amount >= p.invoiceTotal ? 'COMPLETED' : (p.amount > 0 ? 'PARTIAL' : 'PENDING'),
        note: p.note || '',
        tenantId: p.tenantId,
        createdAt: p.createdAt,
        paymentHistory: paymentHistory
      };
    });
    
    console.log(`✅ [PAYMENTS API] Returning ${transformedPayments.length} payments`);
    if (transformedPayments.length > 0) {
      console.log('📝 First payment:', {
        reference: transformedPayments[0].reference,
        type: transformedPayments[0].type,
        status: transformedPayments[0].status,
        amount: transformedPayments[0].amount
      });
    }
    
    res.json({
      success: true,
      data: transformedPayments
    });
  } catch (error) {
    next(error);
  }
};

// Get payment by ID
exports.getPaymentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const payments = await db.query(
      `SELECT p.*, i.reference as invoice_reference, i.total as invoice_total, i.status as invoice_status
       FROM payments p
       LEFT JOIN invoices i ON p.invoice_id = i.id
       WHERE p.id = ?
       LIMIT 1`,
      [id]
    );

    if (!payments || payments.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    const payment = payments[0];

    if (req.tenantId && payment.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: payment
    });
  } catch (error) {
    next(error);
  }
};

// Create payment
exports.createPayment = async (req, res, next) => {
  try {
    const { 
      id,
      tenantId, 
      invoiceId, 
      amount, 
      method, 
      date,
      paymentDate, 
      reference, 
      note,
      notes 
    } = req.body;

    // Support both camelCase (frontend) and snake_case (backend)
    const finalInvoiceId = invoiceId;
    const finalAmount = amount;
    const finalMethod = method;
    const finalDate = date || paymentDate || new Date().toISOString().split('T')[0];
    const finalNotes = note || notes || '';

    if (!finalInvoiceId || finalAmount === undefined || !finalMethod) {
      return res.status(400).json({
        success: false,
        message: 'Invoice ID, amount and method are required'
      });
    }

    // Verify invoice exists
    const invoice = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [finalInvoiceId]);
    if (!invoice || invoice.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    const paymentId = id || uuidv4();
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    
    await db.query(
      `INSERT INTO payments (id, tenant_id, invoice_id, amount, payment_method, payment_date, reference, notes, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [paymentId, tenantId || req.tenantId, finalInvoiceId, finalAmount, finalMethod, finalDate, reference || null, finalNotes, now]
    );

    const created = await db.query(`
      SELECT 
        p.id,
        p.reference,
        p.invoice_id as invoiceId,
        i.reference as invoiceReference,
        i.partner_name as partnerName,
        p.payment_date as date,
        p.amount,
        i.currency,
        p.payment_method as method,
        i.type as invoiceType,
        p.notes as note,
        p.tenant_id as tenantId,
        p.created_at as createdAt,
        i.total as invoiceTotal
      FROM payments p
      INNER JOIN invoices i ON p.invoice_id = i.id
      WHERE p.id = ?
    `, [paymentId]);
    
    // Transform to match frontend expectations
    const payment = created[0];
    const transformed = {
      id: payment.id,
      reference: payment.reference,
      invoiceId: payment.invoiceId,
      invoiceReference: payment.invoiceReference,
      partnerName: payment.partnerName,
      date: payment.date,
      amount: parseFloat(payment.amount),
      currency: payment.currency,
      method: payment.method,
      type: payment.invoiceType === 'ORDER' ? 'OUTGOING' : 'INCOMING',
      status: payment.amount >= payment.invoiceTotal ? 'COMPLETED' : (payment.amount > 0 ? 'PARTIAL' : 'PENDING'),
      note: payment.note || '',
      tenantId: payment.tenantId,
      createdAt: payment.createdAt,
      paymentHistory: []
    };
    
    res.status(201).json({
      success: true,
      data: transformed
    });
  } catch (error) {
    next(error);
  }
};

// Update payment
exports.updatePayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { 
      amount, 
      method, 
      date,
      paymentDate, 
      reference, 
      note,
      notes,
      paymentHistory 
    } = req.body;

    const existing = await db.query('SELECT * FROM payments WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const finalDate = date || paymentDate || existing[0].payment_date;
    const finalMethod = method || existing[0].payment_method;
    const finalNotes = note !== undefined ? note : (notes !== undefined ? notes : existing[0].notes);
    const finalAmount = amount !== undefined ? amount : existing[0].amount;
    const finalReference = reference !== undefined ? reference : existing[0].reference;
    
    // Handle payment_history
    let finalPaymentHistory = existing[0].payment_history;
    if (paymentHistory !== undefined) {
      finalPaymentHistory = JSON.stringify(paymentHistory);
    }

    await db.query(
      `UPDATE payments 
       SET amount = ?, payment_method = ?, payment_date = ?, reference = ?, notes = ?, payment_history = ?
       WHERE id = ?`,
      [
        finalAmount,
        finalMethod,
        finalDate,
        finalReference,
        finalNotes,
        finalPaymentHistory,
        id
      ]
    );

    // Fetch updated payment with invoice info
    const updated = await db.query(`
      SELECT 
        p.id,
        p.reference,
        p.invoice_id as invoiceId,
        i.reference as invoiceReference,
        i.partner_name as partnerName,
        p.payment_date as date,
        p.amount,
        i.currency,
        p.payment_method as method,
        i.type as invoiceType,
        p.notes as note,
        p.tenant_id as tenantId,
        p.created_at as createdAt,
        p.payment_history as paymentHistoryJson,
        i.total as invoiceTotal
      FROM payments p
      INNER JOIN invoices i ON p.invoice_id = i.id
      WHERE p.id = ?
    `, [id]);
    
    // Transform response
    const payment = updated[0];
    let parsedHistory = [];
    if (payment.paymentHistoryJson) {
      try {
        parsedHistory = typeof payment.paymentHistoryJson === 'string' 
          ? JSON.parse(payment.paymentHistoryJson)
          : payment.paymentHistoryJson;
        if (!Array.isArray(parsedHistory)) parsedHistory = [];
      } catch (e) {
        console.error('Error parsing payment_history', e);
      }
    }
    
    const transformed = {
      id: payment.id,
      reference: payment.reference,
      invoiceId: payment.invoiceId,
      invoiceReference: payment.invoiceReference,
      partnerName: payment.partnerName,
      date: payment.date,
      amount: parseFloat(payment.amount),
      currency: payment.currency,
      method: payment.method,
      type: payment.invoiceType === 'ORDER' ? 'OUTGOING' : 'INCOMING',
      status: payment.amount >= payment.invoiceTotal ? 'COMPLETED' : (payment.amount > 0 ? 'PARTIAL' : 'PENDING'),
      note: payment.note || '',
      tenantId: payment.tenantId,
      createdAt: payment.createdAt,
      paymentHistory: parsedHistory
    };
    
    res.json({
      success: true,
      data: transformed
    });
  } catch (error) {
    next(error);
  }
};

// Delete payment
exports.deletePayment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM payments WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query('DELETE FROM payments WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Payment deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
