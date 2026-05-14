const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Transform expense from DB (snake_case) to API (camelCase)
function transformExpense(exp) {
  return {
    id: exp.id,
    tenantId: exp.tenant_id,
    reference: exp.reference,
    category: exp.category,
    description: exp.description,
    amount: exp.amount,
    currency: exp.currency,
    date: exp.date,
    paymentMethod: exp.payment_method,
    supplierId: exp.supplier_id,
    vendor: exp.supplier_id,
    receiptUrl: exp.receipt_url,
    status: exp.status || 'DRAFT',
    currentApprovalLevel: exp.current_approval_level || 0,
    createdBy: exp.created_by,
    createdAt: exp.created_at,
    updatedAt: exp.updated_at
  };
}

// List expenses
exports.listExpenses = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const category = req.query.category;
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;
    
    let sql = 'SELECT * FROM expenses WHERE 1=1';
    const params = [];

    if (tenantId) {
      sql += ' AND tenant_id = ?';
      params.push(tenantId);
    }

    // 🔒 Agent restriction: users without expenses.approve only see their own expenses
    const userPermissions = req.user?.permissions || [];
    const hasApprovePermission = Array.isArray(userPermissions)
      ? (userPermissions.includes('*') || userPermissions.includes('expenses.approve'))
      : false;
    
    if (!hasApprovePermission && req.user?.id) {
      sql += ' AND created_by = ?';
      params.push(req.user.id);
    }

    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }

    if (startDate) {
      sql += ' AND date >= ?';
      params.push(startDate);
    }

    if (endDate) {
      sql += ' AND date <= ?';
      params.push(endDate);
    }

    sql += ' ORDER BY date DESC, created_at DESC LIMIT ? OFFSET ?';
    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    params.push(limit, offset);

    const expenses = await db.query(sql, params);
    
    res.json({
      success: true,
      data: expenses.map(transformExpense)
    });
  } catch (error) {
    next(error);
  }
};

// Get expense by ID
exports.getExpenseById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const expenses = await db.query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [id]);

    if (!expenses || expenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    const expense = expenses[0];

    if (req.tenantId && expense.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: transformExpense(expense)
    });
  } catch (error) {
    next(error);
  }
};

// Create expense
exports.createExpense = async (req, res, next) => {
  try {
    const { tenantId, category, description, amount, currency, date, paymentMethod, payment_method, supplier, supplierId, receiptUrl, createdBy } = req.body;
    const finalSupplierId = supplierId || supplier; // Accept both for compatibility
    const finalTenantId = tenantId || req.tenantId || req.query.tenantId;
    const finalPaymentMethod = paymentMethod || payment_method;
    // 🔒 Always use authenticated user's ID as creator
    const finalCreatedBy = req.user?.id || createdBy || null;

    if (!category || !amount || !date) {
      return res.status(400).json({
        success: false,
        message: 'Category, amount and date are required'
      });
    }

    const id = uuidv4();

    // Generate reference: EXP-YYYY-NNNN
    let reference = null;
    try {
      const settings = await db.query(
        'SELECT expense_prefix, expense_counter FROM document_settings WHERE tenant_id = ? LIMIT 1',
        [finalTenantId]
      );
      const prefix = settings && settings.length > 0 && settings[0].expense_prefix ? settings[0].expense_prefix : 'EXP-';
      const counter = settings && settings.length > 0 && settings[0].expense_counter ? settings[0].expense_counter : 1;
      const year = new Date().getFullYear();
      reference = `${prefix}${year}-${String(counter).padStart(4, '0')}`;
      
      // Increment counter
      if (settings && settings.length > 0) {
        await db.query(
          'UPDATE document_settings SET expense_counter = expense_counter + 1 WHERE tenant_id = ?',
          [finalTenantId]
        );
      }
    } catch (e) {
      // Fallback reference
      reference = `EXP-${Date.now()}`;
    }
    
    await db.query(
      `INSERT INTO expenses (id, tenant_id, reference, category, description, amount, currency, date, payment_method, supplier_id, receipt_url, status, current_approval_level, created_by) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?)`,
      [id, finalTenantId, reference, category, description || null, amount, currency || 'USD', date, finalPaymentMethod || null, finalSupplierId || null, receiptUrl || null, finalCreatedBy]
    );

    const created = await db.query('SELECT * FROM expenses WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: transformExpense(created[0])
    });
  } catch (error) {
    next(error);
  }
};

// Update expense
exports.updateExpense = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { 
      category, description, amount, currency, date, 
      paymentMethod, payment_method, 
      supplier, supplierId, supplier_id,
      receiptUrl, receipt_url 
    } = req.body;
    
    // Accept both camelCase and snake_case for compatibility
    const finalSupplierId = supplierId || supplier_id || supplier;
    const finalPaymentMethod = paymentMethod || payment_method;
    const finalReceiptUrl = receiptUrl || receipt_url;

    const existing = await db.query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const { status, current_approval_level } = req.body;

    await db.query(
      `UPDATE expenses 
       SET category = ?, description = ?, amount = ?, currency = ?, date = ?, payment_method = ?, supplier_id = ?, receipt_url = ?, status = ?, current_approval_level = ?
       WHERE id = ?`,
      [
        category || existing[0].category,
        description !== undefined ? description : existing[0].description,
        amount !== undefined ? amount : existing[0].amount,
        currency || existing[0].currency,
        date || existing[0].date,
        paymentMethod !== undefined ? paymentMethod : existing[0].payment_method,
        finalSupplierId !== undefined ? finalSupplierId : existing[0].supplier_id,
        receiptUrl !== undefined ? receiptUrl : existing[0].receipt_url,
        status || existing[0].status,
        current_approval_level !== undefined ? current_approval_level : existing[0].current_approval_level,
        id
      ]
    );

    const updated = await db.query('SELECT * FROM expenses WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: transformExpense(updated[0])
    });
  } catch (error) {
    next(error);
  }
};

// Delete expense
exports.deleteExpense = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // 🔒 Agents can only delete their own DRAFT expenses
    const userPerms = req.user?.permissions || [];
    const canDeleteAll = Array.isArray(userPerms)
      ? (userPerms.includes('*') || userPerms.includes('expenses.delete'))
      : false;
    
    if (!canDeleteAll) {
      if (existing[0].created_by !== req.user?.id) {
        return res.status(403).json({
          success: false,
          message: 'You can only delete your own expenses'
        });
      }
      if (existing[0].status !== 'DRAFT') {
        return res.status(403).json({
          success: false,
          message: 'Only draft expenses can be deleted'
        });
      }
    }

    await db.query('DELETE FROM expenses WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Expense deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
