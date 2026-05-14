const { pool } = require('../config/database');

/**
 * Migration 008: Add legal and banking fields to company_settings
 * Add columns for: RCCM, ID National, NIF, TVA Number, Capital Social, Bank Reference
 */

async function up() {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Adding legal and banking columns to company_settings...');
    
    // Add new columns to company_settings
    await connection.query(`
      ALTER TABLE company_settings
      ADD COLUMN IF NOT EXISTS rccm VARCHAR(100) AFTER tax_id,
      ADD COLUMN IF NOT EXISTS id_nat VARCHAR(100) AFTER rccm,
      ADD COLUMN IF NOT EXISTS nif VARCHAR(100) AFTER id_nat,
      ADD COLUMN IF NOT EXISTS tva_num VARCHAR(100) AFTER nif,
      ADD COLUMN IF NOT EXISTS capital_social VARCHAR(100) AFTER tva_num,
      ADD COLUMN IF NOT EXISTS bank_reference VARCHAR(255) AFTER capital_social
    `);
    
    console.log('✅ Columns added to company_settings');
    
    await connection.commit();
    console.log('✅ Migration 008 completed successfully');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 008 failed:', error);
    throw error;
  } finally {
    connection.release();
  }
}

async function down() {
  const connection = await db.getConnection();
  
  try {
    await connection.beginTransaction();
    
    console.log('🔄 Removing legal and banking columns from company_settings...');
    
    await connection.query(`
      ALTER TABLE company_settings
      DROP COLUMN IF EXISTS rccm,
      DROP COLUMN IF EXISTS id_nat,
      DROP COLUMN IF EXISTS nif,
      DROP COLUMN IF EXISTS tva_num,
      DROP COLUMN IF EXISTS capital_social,
      DROP COLUMN IF EXISTS bank_reference
    `);
    
    console.log('✅ Columns removed from company_settings');
    
    await connection.commit();
    console.log('✅ Migration 008 rollback completed');
  } catch (error) {
    await connection.rollback();
    console.error('❌ Migration 008 rollback failed:', error);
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
