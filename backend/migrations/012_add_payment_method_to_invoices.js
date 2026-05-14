/**
 * Migration: Add payment_method column to invoices table
 * This column stores the payment method for each invoice
 */

const db = require('../config/database');

async function up() {
  console.log('🔄 Running migration: Add payment_method to invoices...');
  
  try {
    // Check if column already exists
    const columns = await db.query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'payment_method'
    `);
    
    if (columns.length > 0) {
      console.log('✅ Column payment_method already exists in invoices table');
      return;
    }
    
    // Add payment_method column
    await db.query(`
      ALTER TABLE invoices 
      ADD COLUMN payment_method VARCHAR(50) DEFAULT NULL
    `);
    
    console.log('✅ Added payment_method column to invoices table');
    
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    throw error;
  }
}

async function down() {
  console.log('🔄 Rolling back migration: Remove payment_method from invoices...');
  
  try {
    await db.query(`
      ALTER TABLE invoices 
      DROP COLUMN payment_method
    `);
    
    console.log('✅ Removed payment_method column from invoices table');
    
  } catch (error) {
    console.error('❌ Rollback failed:', error.message);
    throw error;
  }
}

// Run migration if executed directly
if (require.main === module) {
  up()
    .then(() => {
      console.log('✅ Migration completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Migration failed:', error);
      process.exit(1);
    });
}

module.exports = { up, down };
