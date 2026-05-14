/**
 * Migration 015: Password reset codes
 * Creates table to store OTP codes for password reset flow.
 */

const db = require('../config/database');

async function runMigration() {
  console.log('🔄 Running migration 015: Create password_reset_codes table...');

  try {
    const tables = await db.query(
      "SHOW TABLES LIKE 'password_reset_codes'"
    );

    if (tables && tables.length > 0) {
      console.log('  ℹ️  Table password_reset_codes already exists, skipping.');
      return;
    }

    await db.query(`
      CREATE TABLE password_reset_codes (
        id VARCHAR(36) NOT NULL,
        user_id VARCHAR(36) NOT NULL,
        email VARCHAR(255) NOT NULL,
        code_hash VARCHAR(255) NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        used TINYINT(1) NOT NULL DEFAULT 0,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_prc_email (email),
        INDEX idx_prc_user_id (user_id),
        INDEX idx_prc_expires_at (expires_at),
        CONSTRAINT fk_prc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    console.log('  ✅ Created table password_reset_codes');
  } catch (err) {
    console.error('  ❌ Migration 015 failed:', err.message);
    throw err;
  }
}

if (require.main === module) {
  runMigration()
    .then(() => {
      console.log('✅ Migration 015 completed');
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Migration 015 error:', err);
      process.exit(1);
    });
}

module.exports = runMigration;
