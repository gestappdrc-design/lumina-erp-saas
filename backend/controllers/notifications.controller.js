const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List approval notifications for a tenant
exports.listNotifications = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const { userId } = req.query;

    // JOIN with users table to resolve submitted_by name
    let sql = `
      SELECT 
        n.*,
        u.name as submitter_name,
        u.email as submitter_email
      FROM approval_notifications n
      LEFT JOIN users u ON n.submitted_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND n.tenant_id = ?';
      params.push(tenantId);
    }

    // Filter by assigned user if provided
    if (userId) {
      sql += ' AND n.assigned_to_user_id = ?';
      params.push(userId);
    }

    sql += ' ORDER BY n.created_at DESC';

    const notifications = await db.query(sql, params);
    
    // Transform snake_case to camelCase for frontend
    // Use resolved user name from JOIN instead of UUID
    const transformedNotifications = notifications.map(n => ({
      id: n.id,
      tenantId: n.tenant_id,
      invoiceId: n.invoice_id,
      invoiceReference: n.invoice_reference,
      invoiceType: n.invoice_type,      expenseId: n.expense_id,
      expenseReference: n.expense_reference,
      entityType: n.entity_type || (n.expense_id ? 'EXPENSE' : 'INVOICE'),      partnerName: n.partner_name,
      amount: n.amount,
      currency: n.currency,
      submittedBy: n.submitter_name || n.submitter_email || n.submitted_by, // Use name, fallback to email, then UUID
      submittedAt: n.submitted_at,
      message: n.message,
      assignedToUserId: n.assigned_to_user_id,
      assignedToRole: n.assigned_to_role,
      workflowRuleId: n.workflow_rule_id,
      isRead: n.is_read,
      createdAt: n.created_at
    }));
    
    res.json({
      success: true,
      data: transformedNotifications
    });
  } catch (error) {
    next(error);
  }
};

// Create approval notification (supports both invoices and expenses)
exports.createNotification = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    const {
      invoiceId,
      invoiceReference,
      invoiceType,
      expenseId,
      expenseReference,
      entityType,
      partnerName,
      amount,
      currency,
      submittedBy,
      submittedAt,
      message,
      assignedToUserId,
      assignedToRole,
      workflowRuleId
    } = req.body;

    console.log('📝 Creating notification with body:', JSON.stringify(req.body, null, 2));

    // Require either invoiceId or expenseId
    if (!invoiceId && !expenseId) {
      return res.status(400).json({
        success: false,
        message: 'Either Invoice ID or Expense ID is required'
      });
    }

    if (!assignedToUserId) {
      return res.status(400).json({
        success: false,
        message: 'Assigned user ID is required'
      });
    }

    const id = uuidv4();
    const resolvedEntityType = entityType || (expenseId ? 'EXPENSE' : 'INVOICE');
    
    // Convert ISO date string to MySQL-compatible format
    const resolvedSubmittedAt = submittedAt 
      ? new Date(submittedAt).toISOString().slice(0, 19).replace('T', ' ')
      : new Date().toISOString().slice(0, 19).replace('T', ' ');

    await db.query(
      `INSERT INTO approval_notifications (
        id, tenant_id, invoice_id, invoice_reference, invoice_type,
        expense_id, expense_reference, entity_type,
        partner_name, amount, currency, submitted_by, submitted_at,
        message, assigned_to_user_id, assigned_to_role, workflow_rule_id, is_read
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        tenantId,
        invoiceId || null,
        invoiceReference || null,
        invoiceType || null,
        expenseId || null,
        expenseReference || null,
        resolvedEntityType,
        partnerName || null,
        amount || null,
        currency || null,
        submittedBy || null,
        resolvedSubmittedAt,
        message || null,
        assignedToUserId,
        assignedToRole || null,
        workflowRuleId || null,
        false
      ]
    );

    const created = await db.query('SELECT * FROM approval_notifications WHERE id = ?', [id]);
    
    const transformed = {
      id: created[0].id,
      tenantId: created[0].tenant_id,
      invoiceId: created[0].invoice_id,
      invoiceReference: created[0].invoice_reference,
      invoiceType: created[0].invoice_type,
      expenseId: created[0].expense_id,
      expenseReference: created[0].expense_reference,
      entityType: created[0].entity_type,
      partnerName: created[0].partner_name,
      amount: created[0].amount,
      currency: created[0].currency,
      submittedBy: created[0].submitted_by,
      submittedAt: created[0].submitted_at,
      message: created[0].message,
      assignedToUserId: created[0].assigned_to_user_id,
      assignedToRole: created[0].assigned_to_role,
      workflowRuleId: created[0].workflow_rule_id,
      isRead: created[0].is_read,
      createdAt: created[0].created_at
    };
    
    res.status(201).json({
      success: true,
      data: transformed
    });
  } catch (error) {
    next(error);
  }
};

// Mark notification as read
exports.markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    await db.query('UPDATE approval_notifications SET is_read = TRUE WHERE id = ?', [id]);
    
    const updated = await db.query('SELECT * FROM approval_notifications WHERE id = ?', [id]);
    
    // Transform to camelCase
    const transformed = updated[0] ? {
      id: updated[0].id,
      tenantId: updated[0].tenant_id,
      invoiceId: updated[0].invoice_id,
      invoiceReference: updated[0].invoice_reference,
      invoiceType: updated[0].invoice_type,
      expenseId: updated[0].expense_id,
      expenseReference: updated[0].expense_reference,
      entityType: updated[0].entity_type || (updated[0].expense_id ? 'EXPENSE' : 'INVOICE'),
      partnerName: updated[0].partner_name,
      amount: updated[0].amount,
      currency: updated[0].currency,
      submittedBy: updated[0].submitted_by,
      submittedAt: updated[0].submitted_at,
      message: updated[0].message,
      assignedToUserId: updated[0].assigned_to_user_id,
      assignedToRole: updated[0].assigned_to_role,
      workflowRuleId: updated[0].workflow_rule_id,
      isRead: updated[0].is_read,
      createdAt: updated[0].created_at
    } : null;
    
    res.json({
      success: true,
      data: transformed
    });
  } catch (error) {
    next(error);
  }
};

// Delete notification
exports.deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    
    // Verify tenant ownership
    const existing = await db.query('SELECT * FROM approval_notifications WHERE id = ? AND tenant_id = ?', [id, tenantId]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }
    
    await db.query('DELETE FROM approval_notifications WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Notification deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = exports;
