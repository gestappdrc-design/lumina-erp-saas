const { pool } = require('../config/database');

/**
 * Migration 009: Add additional fields to document_settings
 * Add columns for: primaryColor, showTaxColumn, showDiscountColumn, footerNotes
 */

async function up() {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Adding document display fields to document_settings...');
    
    // Add new columns to document_settings
    await connection.query(`
      ALTER TABLE document_settings
      ADD COLUMN IF NOT EXISTS primary_color VARCHAR(7) DEFAULT '#EA410C' AFTER template_style,
      ADD COLUMN IF NOT EXISTS show_tax_column BOOLEAN DEFAULT TRUE AFTER primary_color,
      ADD COLUMN IF NOT EXISTS show_discount_column BOOLEAN DEFAULT TRUE AFTER show_tax_column,
      ADD COLUMN IF NOT EXISTS footer_notes TEXT AFTER show_discount_column
    `);
    
    console.log('✅ Columns added to document_settings');
    
    await connection.commit();
    console.log('✅ Migration 009 completed successfully');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 009 failed:', error);
    throw error;
  } finally {
    connection.release();
  }
}

async function down() {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Removing document display fields from document_settings...');
    
    await connection.query(`
      ALTER TABLE document_settings
      DROP COLUMN IF EXISTS primary_color,
      DROP COLUMN IF EXISTS show_tax_column,
      DROP COLUMN IF EXISTS show_discount_column,
      DROP COLUMN IF EXISTS footer_notes
    `);
    
    console.log('✅ Columns removed from document_settings');
    
    await connection.commit();
    console.log('✅ Migration 009 rollback completed');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 009 rollback failed:', error);
    throw error;
  } finally {
    connection.release();
  }
}

// Run migration
if (require.main === module) {
  up()
    .then(() => {
      console.log('Migration completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

module.exports = { up, down };
