/**
 * Migration 013: Add DGI normalization columns to invoices table
 * 
 * The DGI controller writes to `dgi_reference` and `dgi_status` on the invoices table,
 * but these columns were never created in the schema. This migration adds them.
 * 
 * Also fixes normalized_invoices.mef and .nim to allow empty strings (for FAILED records).
 */

const db = require('../config/database');

async function up() {
  console.log('🔄 Running migration 013: Add DGI columns to invoices + fix normalized_invoices...');

  try {
    // =============================================
    // 1. Add dgi_reference column to invoices
    // =============================================
    const dgiRefCol = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'dgi_reference'
    `);

    if (dgiRefCol.length === 0) {
      await db.query(`
        ALTER TABLE invoices 
        ADD COLUMN dgi_reference VARCHAR(255) DEFAULT NULL
      `);
      console.log('  ✅ Added dgi_reference column to invoices');
    } else {
      console.log('  ℹ️  dgi_reference already exists on invoices');
    }

    // =============================================
    // 2. Add dgi_status column to invoices
    // =============================================
    const dgiStatusCol = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'dgi_status'
    `);

    if (dgiStatusCol.length === 0) {
      await db.query(`
        ALTER TABLE invoices 
        ADD COLUMN dgi_status VARCHAR(50) DEFAULT NULL
      `);
      console.log('  ✅ Added dgi_status column to invoices');
    } else {
      console.log('  ℹ️  dgi_status already exists on invoices');
    }

    // =============================================
    // 3. Add index on dgi_status for filtering
    // =============================================
    const dgiStatusIdx = await db.query(`
      SELECT INDEX_NAME 
      FROM INFORMATION_SCHEMA.STATISTICS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invoices' 
      AND INDEX_NAME = 'idx_dgi_status'
    `);

    if (dgiStatusIdx.length === 0) {
      await db.query(`
        ALTER TABLE invoices 
        ADD INDEX idx_dgi_status (dgi_status)
      `);
      console.log('  ✅ Added idx_dgi_status index');
    }

    // =============================================
    // 4. Fix normalized_invoices: allow NULL/empty for mef and nim
    //    (FAILED records insert empty strings)
    //    Also add CANCELLED to status ENUM
    // =============================================
    try {
      await db.query(`
        ALTER TABLE normalized_invoices 
        MODIFY COLUMN mef VARCHAR(100) DEFAULT '',
        MODIFY COLUMN nim VARCHAR(100) DEFAULT '',
        MODIFY COLUMN status ENUM('NORMALIZING', 'NORMALIZED', 'FAILED', 'CANCELLED') DEFAULT 'NORMALIZING'
      `);
      console.log('  ✅ Fixed normalized_invoices mef/nim and added CANCELLED to status ENUM');
    } catch (alterErr) {
      console.log('  ℹ️  normalized_invoices mef/nim already allows empty:', alterErr.message);
    }

    console.log('✅ Migration 013 completed successfully');

  } catch (error) {
    console.error('❌ Migration 013 failed:', error.message);
    throw error;
  }
}

async function down() {
  console.log('🔄 Rolling back migration 013...');

  try {
    // Remove columns (safe: check existence first)
    const dgiRefCol = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'dgi_reference'
    `);
    if (dgiRefCol.length > 0) {
      await db.query('ALTER TABLE invoices DROP COLUMN dgi_reference');
      console.log('  ✅ Dropped dgi_reference');
    }

    const dgiStatusCol = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'dgi_status'
    `);
    if (dgiStatusCol.length > 0) {
      await db.query('ALTER TABLE invoices DROP COLUMN dgi_status');
      console.log('  ✅ Dropped dgi_status');
    }

    console.log('✅ Rollback 013 completed');
  } catch (error) {
    console.error('❌ Rollback 013 failed:', error.message);
    throw error;
  }
}

// Allow running directly: node migrations/013_add_dgi_columns_to_invoices.js
if (require.main === module) {
  up().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = { up, down };
