const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List workflow rules
exports.listWorkflowRules = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    
    let sql = 'SELECT * FROM workflow_rules WHERE 1=1';
    const params = [];

    if (tenantId) {
      sql += ' AND tenant_id = ?';
      params.push(tenantId);
    }

    sql += ' ORDER BY priority ASC';

    const rules = await db.query(sql, params);

    // Collect all unique approver userIds across all rules to batch-fetch user details (avoid N+1)
    const parsedRules = rules.map((rule) => {
      let approvers = [];
      let condition = {};
      try {
        approvers = typeof rule.approvers === 'string' ? JSON.parse(rule.approvers) : (rule.approvers || []);
      } catch (e) {
        console.error('Failed to parse approvers:', e);
      }
      try {
        condition = typeof rule.condition === 'string' ? JSON.parse(rule.condition) : (rule.condition || {});
      } catch (e) {
        console.error('Failed to parse condition:', e);
      }
      return { rule, approvers: Array.isArray(approvers) ? approvers : [], condition };
    });

    const allUserIds = [...new Set(parsedRules.flatMap(p => p.approvers).filter(Boolean))];

    // Single batched query instead of one per approver
    let usersById = new Map();
    if (allUserIds.length > 0) {
      const placeholders = allUserIds.map(() => '?').join(',');
      const users = await db.query(
        `SELECT u.id, u.name, u.email, r.name as role_name
         FROM users u
         LEFT JOIN roles r ON u.role_id = r.id
         WHERE u.id IN (${placeholders})`,
        allUserIds
      );
      usersById = new Map(users.map(u => [u.id, u]));
    }

    const enrichedRules = parsedRules.map(({ rule, approvers, condition }) => ({
      ...rule,
      condition,
      approvers: approvers
        .map(userId => {
          const u = usersById.get(userId);
          if (!u) return null;
          return { userId: u.id, name: u.name, email: u.email, role: u.role_name || 'User' };
        })
        .filter(Boolean)
    }));
    
    res.json({
      success: true,
      data: enrichedRules
    });
  } catch (error) {
    next(error);
  }
};

// Get workflow rule by ID
exports.getWorkflowRuleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const rules = await db.query('SELECT * FROM workflow_rules WHERE id = ? LIMIT 1', [id]);

    if (!rules || rules.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Workflow rule not found'
      });
    }

    const rule = rules[0];

    if (req.tenantId && rule.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: rule
    });
  } catch (error) {
    next(error);
  }
};

// Create workflow rule
exports.createWorkflowRule = async (req, res, next) => {
  try {
    const { tenantId, entityType, condition, approvers, priority, isActive } = req.body;

    if (!entityType || !approvers) {
      return res.status(400).json({
        success: false,
        message: 'Entity type and approvers are required'
      });
    }

    const id = uuidv4();
    
    await db.query(
      `INSERT INTO workflow_rules (id, tenant_id, entity_type, \`condition\`, approvers, priority, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id, 
        tenantId || req.tenantId, 
        entityType, 
        condition ? JSON.stringify(condition) : null, 
        JSON.stringify(approvers), 
        priority || 0, 
        isActive !== undefined ? isActive : true
      ]
    );

    const created = await db.query('SELECT * FROM workflow_rules WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update workflow rule
exports.updateWorkflowRule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { entityType, condition, approvers, priority, isActive } = req.body;

    const existing = await db.query('SELECT * FROM workflow_rules WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Workflow rule not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query(
      `UPDATE workflow_rules 
       SET entity_type = ?, \`condition\` = ?, approvers = ?, priority = ?, is_active = ?
       WHERE id = ?`,
      [
        entityType || existing[0].entity_type,
        condition ? JSON.stringify(condition) : existing[0].condition,
        approvers ? JSON.stringify(approvers) : existing[0].approvers,
        priority !== undefined ? priority : existing[0].priority,
        isActive !== undefined ? isActive : existing[0].is_active,
        id
      ]
    );

    const updated = await db.query('SELECT * FROM workflow_rules WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete workflow rule
exports.deleteWorkflowRule = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM workflow_rules WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Workflow rule not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query('DELETE FROM workflow_rules WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Workflow rule deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Approve an invoice (main approval logic with multi-level support)
exports.approveInvoice = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const { userId, comment } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }

    // Get invoice
    const invoices = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [invoiceId]);
    
    if (!invoices || invoices.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    const invoice = invoices[0];

    // Validate tenant access
    if (req.tenantId && invoice.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // 🔐 Get all workflow rules for this entity type, sorted by priority (level)
    const entityType = invoice.type === 'ORDER' ? 'ORDER' : 'INVOICE';
    const allRules = await db.query(
      `SELECT * FROM workflow_rules 
       WHERE entity_type = ? AND tenant_id = ? AND is_active = TRUE
       ORDER BY priority ASC`,
      [entityType, invoice.tenant_id]
    );

    // Filter rules that match the invoice amount
    const matchingRules = allRules.filter(rule => {
      const condition = typeof rule.condition === 'string' ? JSON.parse(rule.condition) : rule.condition;
      return invoice.total >= (condition.threshold || 0);
    });

    if (matchingRules.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No approval rules configured for this invoice'
      });
    }

    // Get current approval level (0 = not yet submitted for approval)
    const currentLevel = invoice.current_approval_level || 0;
    const nextLevel = currentLevel + 1;

    console.log(`🔐 [APPROVAL] Invoice ${invoice.reference}: Current level ${currentLevel} → Next level ${nextLevel}`);
    console.log(`🔐 [APPROVAL] Matching rules:`, matchingRules.length);

    // Get user info for approval record
    const users = await db.query('SELECT name FROM users WHERE id = ? LIMIT 1', [userId]);
    const userName = users && users.length > 0 ? users[0].name : 'Unknown';

    // Record approval in history
    const historyId = uuidv4();
    const currentRule = matchingRules.find(r => r.priority === nextLevel);
    
    await db.query(
      `INSERT INTO approval_history (id, invoice_id, level, approved_by, approved_by_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [historyId, invoiceId, nextLevel, userName, userId]
    );

    // Check if this is the last approval level
    const maxLevel = Math.max(...matchingRules.map(r => r.priority));
    
    console.log(`🔐 [APPROVAL] Checking completion: nextLevel=${nextLevel}, maxLevel=${maxLevel}, isComplete=${nextLevel >= maxLevel}`);
    console.log(`🔐 [APPROVAL] Matching rules priorities:`, matchingRules.map(r => r.priority));
    
    // IMPORTANT: We compare nextLevel >= maxLevel because nextLevel represents the level we just approved
    // Example: If we have 2 levels (1 and 2) and nextLevel=2, we just approved level 2, so we're done
    if (nextLevel >= maxLevel) {
      // ✅ All approvals completed - mark as VALIDATED
      console.log(`✅ [APPROVAL] Final approval (level ${nextLevel}/${maxLevel}) - Setting status to VALIDATED`);
      
      await db.query(
        'UPDATE invoices SET status = ?, current_approval_level = ? WHERE id = ?',
        ['VALIDATED', nextLevel, invoiceId]
      );

      // Delete the approval notification since it's fully approved
      await db.query('DELETE FROM approval_notifications WHERE invoice_id = ?', [invoiceId]);

      // 🚚 AUTO-CREATE DELIVERY NOTE for INVOICE and ORDER types
      if (entityType === 'INVOICE' || entityType === 'ORDER') {
        console.log(`🚚 [APPROVAL] Triggering auto-creation of delivery note for ${invoice.reference}`);
        await createDeliveryNoteForApprovedInvoice(invoice);
      }

      // 📦 AUTO-DEDUCT INVENTORY for validated invoices
      try {
        await deductInventoryForInvoice(invoice, userId);
      } catch (invError) {
        console.error('⚠️ [INVENTORY] Error deducting inventory (non-blocking):', invError.message);
      }
    } else {
      // ⏭️ More approvals needed - stay PENDING_APPROVAL and update level
      console.log(`⏭️ [APPROVAL] Intermediate approval (level ${nextLevel}/${maxLevel}) - Staying PENDING_APPROVAL`);
      
      await db.query(
        'UPDATE invoices SET current_approval_level = ? WHERE id = ?',
        [nextLevel, invoiceId]
      );

      // 📬 Create notification for next level approver
      const targetPriority = nextLevel + 1;
      const nextRule = matchingRules.find(r => r.priority === targetPriority);
      
      console.log(`🔍 [NOTIFICATION] Looking for next rule at priority ${targetPriority}:`, nextRule ? 'FOUND' : 'NOT FOUND');
      if (nextRule) {
        console.log(`🔍 [NOTIFICATION] Next rule details:`, {
          id: nextRule.id,
          priority: nextRule.priority,
          approversCount: Array.isArray(nextRule.approvers) ? nextRule.approvers.length : 'not an array'
        });
      }
      
      if (nextRule) {
        const approvers = typeof nextRule.approvers === 'string' 
          ? JSON.parse(nextRule.approvers) 
          : nextRule.approvers;
        
        if (approvers && approvers.length > 0) {
          const nextApproverId = approvers[0];
          
          // Get next approver info
          const nextApproverUsers = await db.query(
            'SELECT u.name, r.name as role_name FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = ? LIMIT 1', 
            [nextApproverId]
          );
          const nextApproverName = nextApproverUsers && nextApproverUsers.length > 0 ? nextApproverUsers[0].name : 'Unknown';
          const nextApproverRole = nextApproverUsers && nextApproverUsers.length > 0 ? nextApproverUsers[0].role_name : 'Approver';
          
          // Delete old notification for previous level
          await db.query(
            'DELETE FROM approval_notifications WHERE invoice_id = ?',
            [invoiceId]
          );
          
          // Create new notification for next level
          const notificationId = uuidv4();
          await db.query(
            `INSERT INTO approval_notifications (
              id, tenant_id, invoice_id, invoice_reference, invoice_type,
              partner_name, amount, currency, submitted_by, message,
              assigned_to_user_id, assigned_to_role, workflow_rule_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              notificationId,
              invoice.tenant_id,
              invoiceId,
              invoice.reference,
              invoice.type,
              invoice.partner_name,
              invoice.total,
              invoice.currency,
              userName,
              `Approval required at level ${nextLevel + 1}`,
              nextApproverId,
              nextApproverRole,
              nextRule.id
            ]
          );
          
          console.log(`📬 [APPROVAL] Created notification for next approver (level ${nextLevel + 1}): ${nextApproverName}`);
        }
      } else {
        console.log(`⚠️ [NOTIFICATION] No next rule found at priority ${targetPriority} - No notification created`);
      }
    }

    const updated = await db.query('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    
    res.json({
      success: true,
      data: updated[0],
      message: nextLevel >= maxLevel 
        ? 'Invoice fully approved and validated' 
        : `Invoice approved at level ${nextLevel}. Waiting for level ${nextLevel + 1} approval.`
    });
  } catch (error) {
    console.error('❌ [APPROVAL] Error:', error);
    next(error);
  }
};

// Reject an invoice
exports.rejectInvoice = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    const { userId, comment } = req.body;

    if (!userId || !comment) {
      return res.status(400).json({
        success: false,
        message: 'User ID and rejection comment are required'
      });
    }

    // Get invoice
    const invoices = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [invoiceId]);
    
    if (!invoices || invoices.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found'
      });
    }

    const invoice = invoices[0];

    // Validate tenant access
    if (req.tenantId && invoice.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Get current approval level
    const currentLevel = invoice.current_approval_level || 1;
    
    // Get user info for rejection record
    const users = await db.query('SELECT name FROM users WHERE id = ? LIMIT 1', [userId]);
    const userName = users && users.length > 0 ? users[0].name : 'Unknown';

    // Get the current rule (if exists)
    const entityType = invoice.type === 'ORDER' ? 'ORDER' : 'INVOICE';
    const currentRules = await db.query(
      `SELECT * FROM workflow_rules 
       WHERE entity_type = ? AND tenant_id = ? AND priority = ? AND is_active = TRUE
       LIMIT 1`,
      [entityType, invoice.tenant_id, currentLevel]
    );

    // Record rejection in history
    const historyId = uuidv4();
    await db.query(
      `INSERT INTO approval_history (id, invoice_id, level, approved_by, approved_by_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        historyId, 
        invoiceId, 
        currentLevel, 
        `REJECTED: ${comment} (by ${userName})`, 
        userId
      ]
    );

    // Update invoice status back to DRAFT and reset approval level
    await db.query(
      'UPDATE invoices SET status = ?, current_approval_level = ? WHERE id = ?',
      ['DRAFT', 0, invoiceId]
    );

    // Delete all approval notifications for this invoice
    await db.query('DELETE FROM approval_notifications WHERE invoice_id = ?', [invoiceId]);

    const updated = await db.query('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    
    console.log(`❌ [REJECTION] Invoice ${invoice.reference} rejected by ${userName} at level ${currentLevel}: ${comment}`);
    
    res.json({
      success: true,
      data: updated[0],
      message: 'Invoice rejected'
    });
  } catch (error) {
    console.error('❌ [REJECTION] Error:', error);
    next(error);
  }
};

// Get approval history for an invoice
exports.getApprovalHistory = async (req, res, next) => {
  try {
    const { invoiceId } = req.params;
    
    // Get approval history with rule info
    const history = await db.query(
      `SELECT 
        ah.id,
        ah.invoice_id,
        ah.level,
        ah.approved_by,
        ah.approved_by_id,
        ah.rule_id,
        ah.approved_at,
        wr.entity_type,
        u.name as user_name,
        u.email as user_email,
        u.role_name
       FROM approval_history ah
       LEFT JOIN users u ON ah.approved_by_id = u.id
       LEFT JOIN workflow_rules wr ON ah.rule_id = wr.id
       WHERE ah.invoice_id = ?
       ORDER BY ah.level ASC, ah.approved_at ASC`,
      [invoiceId]
    );

    // Transform data to include rejection info
    const formattedHistory = history.map(entry => ({
      id: entry.id,
      level: entry.level,
      approvedBy: entry.approved_by,
      approvedById: entry.approved_by_id,
      userName: entry.user_name,
      userEmail: entry.user_email,
      userRole: entry.role_name,
      approvedAt: entry.approved_at,
      ruleId: entry.rule_id,
      entityType: entry.entity_type,
      // Detect if it's a rejection
      isRejection: entry.approved_by && entry.approved_by.startsWith('REJECTED:'),
      // Extract rejection comment if applicable
      rejectionComment: entry.approved_by && entry.approved_by.startsWith('REJECTED:') 
        ? entry.approved_by.replace(/^REJECTED: /, '').replace(/ \(by .+\)$/, '')
        : null
    }));

    res.json({
      success: true,
      data: formattedHistory
    });
  } catch (error) {
    next(error);
  }
};

// Helper: Auto-create delivery note when invoice is approved via workflow
const createDeliveryNoteForApprovedInvoice = async (invoice) => {
  try {
    // Check if delivery note already exists for this invoice
    const existing = await db.query(
      'SELECT id FROM delivery_notes WHERE invoice_id = ? LIMIT 1',
      [invoice.id]
    );
    
    if (existing && existing.length > 0) {
      console.log(`✓ Delivery note already exists for invoice ${invoice.reference}`);
      return;
    }

    // Get partner information for delivery address
    const partners = await db.query(
      'SELECT address FROM partners WHERE id = ? LIMIT 1',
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
    const invoiceItems = await db.query(
      'SELECT product_id, description, quantity FROM invoice_items WHERE invoice_id = ?',
      [invoice.id]
    );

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
    
    console.log(`✅ Auto-created delivery note ${reference} for approved invoice ${invoice.reference}`);
  } catch (error) {
    console.error('❌ Error creating delivery note after approval:', error);
    // Don't throw - this is a non-critical operation
  }
};

// ============================================
// EXPENSE APPROVAL WORKFLOW
// ============================================

// Approve an expense (multi-level support)
exports.approveExpense = async (req, res, next) => {
  try {
    const { expenseId } = req.params;
    const { userId, comment } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }

    // Get expense
    const expenses = await db.query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [expenseId]);
    
    if (!expenses || expenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    const expense = expenses[0];

    // Validate tenant access
    if (req.tenantId && expense.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // 🔐 Get all workflow rules for EXPENSE entity type, sorted by priority (level)
    const allRules = await db.query(
      `SELECT * FROM workflow_rules 
       WHERE entity_type = 'EXPENSE' AND tenant_id = ? AND is_active = TRUE
       ORDER BY priority ASC`,
      [expense.tenant_id]
    );

    // Filter rules that match the expense amount
    const matchingRules = allRules.filter(rule => {
      const condition = typeof rule.condition === 'string' ? JSON.parse(rule.condition) : rule.condition;
      return expense.amount >= (condition.threshold || 0);
    });

    if (matchingRules.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No approval rules configured for expenses'
      });
    }

    // Get current approval level
    const currentLevel = expense.current_approval_level || 0;
    const nextLevel = currentLevel + 1;

    console.log(`🔐 [EXPENSE APPROVAL] Expense ${expense.reference}: Current level ${currentLevel} → Next level ${nextLevel}`);

    // Get user info for approval record
    const users = await db.query('SELECT name FROM users WHERE id = ? LIMIT 1', [userId]);
    const userName = users && users.length > 0 ? users[0].name : 'Unknown';

    // Record approval in history
    const historyId = uuidv4();
    await db.query(
      `INSERT INTO approval_history (id, expense_id, level, approved_by, approved_by_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [historyId, expenseId, nextLevel, userName, userId]
    );

    // Check if this is the last approval level
    const maxLevel = Math.max(...matchingRules.map(r => r.priority));
    
    if (nextLevel >= maxLevel) {
      // ✅ All approvals completed - mark as VALIDATED
      console.log(`✅ [EXPENSE APPROVAL] Final approval (level ${nextLevel}/${maxLevel}) - Setting status to VALIDATED`);
      
      await db.query(
        'UPDATE expenses SET status = ?, current_approval_level = ? WHERE id = ?',
        ['VALIDATED', nextLevel, expenseId]
      );

      // Delete the approval notification since it's fully approved
      await db.query('DELETE FROM approval_notifications WHERE expense_id = ?', [expenseId]);
    } else {
      // ⏭️ More approvals needed - stay PENDING_APPROVAL and update level
      console.log(`⏭️ [EXPENSE APPROVAL] Intermediate approval (level ${nextLevel}/${maxLevel}) - Staying PENDING_APPROVAL`);
      
      await db.query(
        'UPDATE expenses SET current_approval_level = ? WHERE id = ?',
        [nextLevel, expenseId]
      );

      // 📬 Create notification for next level approver
      const targetPriority = nextLevel + 1;
      const nextRule = matchingRules.find(r => r.priority === targetPriority);
      
      if (nextRule) {
        const approvers = typeof nextRule.approvers === 'string' 
          ? JSON.parse(nextRule.approvers) 
          : nextRule.approvers;
        
        if (approvers && approvers.length > 0) {
          const nextApproverId = approvers[0];
          
          // Get next approver info
          const nextApproverUsers = await db.query(
            'SELECT u.name, r.name as role_name FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = ? LIMIT 1', 
            [nextApproverId]
          );
          const nextApproverRole = nextApproverUsers && nextApproverUsers.length > 0 ? nextApproverUsers[0].role_name : 'Approver';
          
          // Delete old notification for previous level
          await db.query('DELETE FROM approval_notifications WHERE expense_id = ?', [expenseId]);
          
          // Create new notification for next level
          const notificationId = uuidv4();
          await db.query(
            `INSERT INTO approval_notifications (
              id, tenant_id, expense_id, expense_reference, entity_type,
              amount, currency, submitted_by, message,
              assigned_to_user_id, assigned_to_role, workflow_rule_id
            ) VALUES (?, ?, ?, ?, 'EXPENSE', ?, ?, ?, ?, ?, ?, ?)`,
            [
              notificationId,
              expense.tenant_id,
              expenseId,
              expense.reference,
              expense.amount,
              expense.currency,
              userName,
              `Expense approval required at level ${nextLevel + 1}`,
              nextApproverId,
              nextApproverRole,
              nextRule.id
            ]
          );
          
          console.log(`📬 [EXPENSE APPROVAL] Created notification for next approver (level ${nextLevel + 1})`);
        }
      }
    }

    const updated = await db.query('SELECT * FROM expenses WHERE id = ?', [expenseId]);
    
    res.json({
      success: true,
      data: updated[0],
      message: nextLevel >= maxLevel 
        ? 'Expense fully approved and validated' 
        : `Expense approved at level ${nextLevel}. Waiting for level ${nextLevel + 1} approval.`
    });
  } catch (error) {
    console.error('❌ [EXPENSE APPROVAL] Error:', error);
    next(error);
  }
};

// Reject an expense
exports.rejectExpense = async (req, res, next) => {
  try {
    const { expenseId } = req.params;
    const { userId, comment } = req.body;

    if (!userId || !comment) {
      return res.status(400).json({
        success: false,
        message: 'User ID and rejection comment are required'
      });
    }

    // Get expense
    const expenses = await db.query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [expenseId]);
    
    if (!expenses || expenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found'
      });
    }

    const expense = expenses[0];

    // Validate tenant access
    if (req.tenantId && expense.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Get current approval level
    const currentLevel = expense.current_approval_level || 1;
    
    // Get user info for rejection record
    const users = await db.query('SELECT name FROM users WHERE id = ? LIMIT 1', [userId]);
    const userName = users && users.length > 0 ? users[0].name : 'Unknown';

    // Record rejection in history
    const historyId = uuidv4();
    await db.query(
      `INSERT INTO approval_history (id, expense_id, level, approved_by, approved_by_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        historyId, 
        expenseId, 
        currentLevel, 
        `REJECTED: ${comment} (by ${userName})`, 
        userId
      ]
    );

    // Update expense status back to DRAFT and reset approval level
    await db.query(
      'UPDATE expenses SET status = ?, current_approval_level = ? WHERE id = ?',
      ['DRAFT', 0, expenseId]
    );

    // Delete all approval notifications for this expense
    await db.query('DELETE FROM approval_notifications WHERE expense_id = ?', [expenseId]);

    const updated = await db.query('SELECT * FROM expenses WHERE id = ?', [expenseId]);
    
    console.log(`❌ [EXPENSE REJECTION] Expense ${expense.reference} rejected by ${userName} at level ${currentLevel}: ${comment}`);
    
    res.json({
      success: true,
      data: updated[0],
      message: 'Expense rejected'
    });
  } catch (error) {
    console.error('❌ [EXPENSE REJECTION] Error:', error);
    next(error);
  }
};

// Get approval history for an expense
exports.getExpenseApprovalHistory = async (req, res, next) => {
  try {
    const { expenseId } = req.params;
    
    const history = await db.query(
      `SELECT 
        ah.id,
        ah.expense_id,
        ah.level,
        ah.approved_by,
        ah.approved_by_id,
        ah.rule_id,
        ah.approved_at,
        wr.entity_type,
        u.name as user_name,
        u.email as user_email,
        r.name as role_name
       FROM approval_history ah
       LEFT JOIN users u ON ah.approved_by_id = u.id
       LEFT JOIN roles r ON u.role_id = r.id
       LEFT JOIN workflow_rules wr ON ah.rule_id = wr.id
       WHERE ah.expense_id = ?
       ORDER BY ah.level ASC, ah.approved_at ASC`,
      [expenseId]
    );

    const formattedHistory = history.map(entry => ({
      id: entry.id,
      level: entry.level,
      approvedBy: entry.approved_by,
      approvedById: entry.approved_by_id,
      userName: entry.user_name,
      userEmail: entry.user_email,
      userRole: entry.role_name,
      approvedAt: entry.approved_at,
      ruleId: entry.rule_id,
      entityType: entry.entity_type,
      isRejection: entry.approved_by && entry.approved_by.startsWith('REJECTED:'),
      rejectionComment: entry.approved_by && entry.approved_by.startsWith('REJECTED:') 
        ? entry.approved_by.replace(/^REJECTED: /, '').replace(/ \(by .+\)$/, '')
        : null
    }));

    res.json({
      success: true,
      data: formattedHistory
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
