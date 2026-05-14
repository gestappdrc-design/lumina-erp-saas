/**
 * Migration 014: Add Expense Approval Workflow
 * 
 * Changes:
 * 1. Add status, current_approval_level, created_by to expenses table
 * 2. Extend workflow_rules.context ENUM to include 'EXPENSE'
 * 3. Add nullable expense_id/expense_reference to approval_notifications
 * 4. Add nullable expense_id to approval_history
 * 5. Make invoice_id nullable in approval_notifications and approval_history
 */

const db = require('../config/database');

async function runMigration() {
  console.log('🔄 Running migration 014: Add Expense Approval Workflow...');
  
  try {
    // 1. Add status and approval columns to expenses table
    console.log('  → Adding status, current_approval_level, created_by to expenses...');
    
    // Check if status column already exists
    const expenseCols = await db.query(`SHOW COLUMNS FROM expenses LIKE 'status'`);
    if (!expenseCols || expenseCols.length === 0) {
      await db.query(`
        ALTER TABLE expenses 
        ADD COLUMN status ENUM('DRAFT', 'PENDING_APPROVAL', 'VALIDATED', 'REJECTED', 'CANCELLED') DEFAULT 'DRAFT' AFTER receipt_url
      `);
      console.log('    ✅ Added status column to expenses');
    } else {
      // Column exists, update ENUM to include workflow statuses
      await db.query(`
        ALTER TABLE expenses 
        MODIFY COLUMN status ENUM('DRAFT', 'PENDING', 'PENDING_APPROVAL', 'APPROVED', 'VALIDATED', 'REJECTED', 'CANCELLED') DEFAULT 'DRAFT'
      `);
      console.log('    ✅ Updated status ENUM on expenses');
    }

    // Check if current_approval_level exists
    const approvalLevelCols = await db.query(`SHOW COLUMNS FROM expenses LIKE 'current_approval_level'`);
    if (!approvalLevelCols || approvalLevelCols.length === 0) {
      await db.query(`
        ALTER TABLE expenses 
        ADD COLUMN current_approval_level INT DEFAULT 0 AFTER status
      `);
      console.log('    ✅ Added current_approval_level column to expenses');
    }

    // Ensure created_by column exists (may already exist from schema)
    const createdByCols = await db.query(`SHOW COLUMNS FROM expenses LIKE 'created_by'`);
    if (!createdByCols || createdByCols.length === 0) {
      await db.query(`
        ALTER TABLE expenses 
        ADD COLUMN created_by VARCHAR(36) AFTER current_approval_level,
        ADD FOREIGN KEY (created_by) REFERENCES users(id)
      `);
      console.log('    ✅ Added created_by column to expenses');
    }

    // Ensure reference column exists
    const refCols = await db.query(`SHOW COLUMNS FROM expenses LIKE 'reference'`);
    if (!refCols || refCols.length === 0) {
      await db.query(`
        ALTER TABLE expenses 
        ADD COLUMN reference VARCHAR(100) AFTER id
      `);
      console.log('    ✅ Added reference column to expenses');
    }

    // Add index on status
    try {
      await db.query(`ALTER TABLE expenses ADD INDEX idx_status (status)`);
      console.log('    ✅ Added index on expenses.status');
    } catch (e) {
      if (e.code === 'ER_DUP_KEYNAME') {
        console.log('    ℹ️ Index idx_status already exists');
      } else {
        throw e;
      }
    }

    // 2. Extend workflow_rules context ENUM to include EXPENSE
    console.log('  → Extending workflow_rules.context ENUM...');
    
    // Check current column definition
    const contextCols = await db.query(`SHOW COLUMNS FROM workflow_rules LIKE 'context'`);
    if (contextCols && contextCols.length > 0) {
      const currentType = contextCols[0].Type;
      if (!currentType.includes('EXPENSE')) {
        await db.query(`
          ALTER TABLE workflow_rules 
          MODIFY COLUMN context ENUM('INVOICE', 'ORDER', 'EXPENSE') NOT NULL
        `);
        console.log('    ✅ Added EXPENSE to workflow_rules.context ENUM');
      } else {
        console.log('    ℹ️ EXPENSE already in workflow_rules.context ENUM');
      }
    }

    // Also check if entity_type column exists (controller uses entity_type, not context)
    const entityTypeCols = await db.query(`SHOW COLUMNS FROM workflow_rules LIKE 'entity_type'`);
    if (entityTypeCols && entityTypeCols.length > 0) {
      console.log('    ℹ️ entity_type column exists (controller uses this)');
    }

    // 3. Add expense_id and expense_reference to approval_notifications
    console.log('  → Adding expense columns to approval_notifications...');
    
    const expenseIdNotif = await db.query(`SHOW COLUMNS FROM approval_notifications LIKE 'expense_id'`);
    if (!expenseIdNotif || expenseIdNotif.length === 0) {
      // First make invoice_id nullable
      await db.query(`
        ALTER TABLE approval_notifications 
        MODIFY COLUMN invoice_id VARCHAR(36) NULL,
        MODIFY COLUMN invoice_reference VARCHAR(100) NULL
      `);
      console.log('    ✅ Made invoice_id/invoice_reference nullable');

      // Add expense columns
      await db.query(`
        ALTER TABLE approval_notifications 
        ADD COLUMN expense_id VARCHAR(36) NULL AFTER invoice_reference,
        ADD COLUMN expense_reference VARCHAR(100) NULL AFTER expense_id,
        ADD COLUMN entity_type ENUM('INVOICE', 'ORDER', 'EXPENSE') DEFAULT 'INVOICE' AFTER expense_reference,
        ADD INDEX idx_expense (expense_id),
        ADD INDEX idx_entity_type (entity_type)
      `);
      console.log('    ✅ Added expense_id, expense_reference, entity_type to approval_notifications');
    } else {
      console.log('    ℹ️ expense_id already exists in approval_notifications');
    }

    // 4. Add expense_id to approval_history
    console.log('  → Adding expense_id to approval_history...');
    
    const expenseIdHist = await db.query(`SHOW COLUMNS FROM approval_history LIKE 'expense_id'`);
    if (!expenseIdHist || expenseIdHist.length === 0) {
      // Make invoice_id nullable
      await db.query(`
        ALTER TABLE approval_history 
        MODIFY COLUMN invoice_id VARCHAR(36) NULL
      `);
      console.log('    ✅ Made approval_history.invoice_id nullable');

      // Add expense_id
      await db.query(`
        ALTER TABLE approval_history 
        ADD COLUMN expense_id VARCHAR(36) NULL AFTER invoice_id,
        ADD INDEX idx_expense (expense_id)
      `);
      console.log('    ✅ Added expense_id to approval_history');
    } else {
      console.log('    ℹ️ expense_id already exists in approval_history');
    }

    // 5. Update existing expenses to have DRAFT status
    console.log('  → Setting existing expenses to DRAFT status...');
    await db.query(`UPDATE expenses SET status = 'DRAFT' WHERE status IS NULL`);
    console.log('    ✅ Updated existing expenses');

    // 6. Add expense_prefix to document_settings
    console.log('  → Adding expense_prefix to document_settings...');
    const expPrefixCols = await db.query(`SHOW COLUMNS FROM document_settings LIKE 'expense_prefix'`);
    if (!expPrefixCols || expPrefixCols.length === 0) {
      await db.query(`
        ALTER TABLE document_settings 
        ADD COLUMN expense_prefix VARCHAR(20) DEFAULT 'EXP-' AFTER delivery_note_prefix,
        ADD COLUMN expense_counter INT DEFAULT 1 AFTER expense_prefix
      `);
      console.log('    ✅ Added expense_prefix and expense_counter to document_settings');
    } else {
      console.log('    ℹ️ expense_prefix already exists in document_settings');
    }

    console.log('✅ Migration 014 completed successfully!');
    
  } catch (error) {
    console.error('❌ Migration 014 failed:', error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  runMigration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = runMigration;
