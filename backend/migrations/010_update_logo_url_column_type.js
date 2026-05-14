/**
 * Migration 010: Update logo_url column type to support base64 images
 * 
 * Changes:
 * - Change logo_url from VARCHAR(500) to LONGTEXT to support base64-encoded images
 * 
 * Base64 images can be very large (a 100KB image becomes ~133KB in base64)
 */

const { pool } = require('../config/database');

async function runMigration() {
  console.log('🔧 Starting migration 010: Update logo_url column type...');
  
  try {
    // Change logo_url column type to LONGTEXT
    await pool.query(`
      ALTER TABLE company_settings
      MODIFY COLUMN logo_url LONGTEXT NULL
    `);
    
    console.log('✅ Migration 010 completed successfully');
    console.log('   - Changed logo_url from VARCHAR(500) to LONGTEXT');
    
  } catch (error) {
    console.error('❌ Migration 010 failed:', error.message);
    throw error;
  } finally {
    await pool.end();
  }
}

// Run migration if executed directly
if (require.main === module) {
  runMigration()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigration };
