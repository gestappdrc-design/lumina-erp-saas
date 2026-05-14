/**
 * Migration 018: Add discount fields to invoices.
 *
 * - invoices.discount_type    ENUM('PERCENT','AMOUNT') NULL
 * - invoices.discount_value   DECIMAL(10,2) DEFAULT 0 (percentage or absolute value entered by user)
 * - invoices.discount_amount  DECIMAL(15,2) DEFAULT 0 (computed monetary discount in invoice currency)
 */

require('dotenv').config();
const db = require('../config/database');

async function columnExists(table, column) {
  const rows = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (await columnExists(table, column)) {
    console.log(`  • ${table}.${column} — already exists, skip`);
    return;
  }
  await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  console.log(`  ✓ ${table}.${column} — added (${definition})`);
}

async function up() {
  console.log('→ Migration 018: add discount fields to invoices\n');

  await addColumnIfMissing('invoices', 'discount_type', "VARCHAR(10) DEFAULT NULL");
  await addColumnIfMissing('invoices', 'discount_value', 'DECIMAL(10,2) DEFAULT 0.00');
  await addColumnIfMissing('invoices', 'discount_amount', 'DECIMAL(15,2) DEFAULT 0.00');

  console.log('\n✓ Migration 018 completed');
}

if (require.main === module) {
  up()
    .then(() => process.exit(0))
    .catch((err) => { console.error('✗ Migration failed:', err); process.exit(1); });
}

module.exports = { up };
