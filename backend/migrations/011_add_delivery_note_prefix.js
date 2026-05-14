const { pool } = require('../config/database');

/**
 * Migration 011: Add delivery_note_prefix and delivery_note_counter to document_settings
 */

async function up() {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Adding delivery_note_prefix and delivery_note_counter to document_settings...');
    
    await connection.query(`
      ALTER TABLE document_settings
      ADD COLUMN IF NOT EXISTS delivery_note_prefix VARCHAR(10) DEFAULT 'DN-' AFTER order_counter,
      ADD COLUMN IF NOT EXISTS delivery_note_counter INT DEFAULT 1 AFTER delivery_note_prefix
    `);
    
    console.log('✅ Columns added to document_settings');
    
    await connection.commit();
    console.log('✅ Migration 011 completed successfully');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 011 failed:', error);
    throw error;
  } finally {
    connection.release();
  }
}

async function down() {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Removing delivery_note_prefix and delivery_note_counter from document_settings...');
    
    await connection.query(`
      ALTER TABLE document_settings
      DROP COLUMN IF EXISTS delivery_note_prefix,
      DROP COLUMN IF EXISTS delivery_note_counter
    `);
    
    console.log('✅ Columns removed from document_settings');
    
    await connection.commit();
    console.log('✅ Migration 011 rollback completed');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 011 rollback failed:', error);
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { up, down };
