/**
 * Migration 016: Add missing fields that the frontend uses but the DB doesn't persist.
 *
 * - products.unit (VARCHAR(20))
 * - invoice_items.unit (VARCHAR(20))
 * - invoices.tax_rate (DECIMAL(5,2))
 *
 * Also ensures DGI columns from migration 013 exist (idempotent).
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
  console.log('→ Migration 016: add missing invoice/product fields\n');

  await addColumnIfMissing('products', 'unit', "VARCHAR(20) NOT NULL DEFAULT 'pcs'");
  await addColumnIfMissing('invoice_items', 'unit', "VARCHAR(20) DEFAULT 'pcs'");
  await addColumnIfMissing('invoices', 'tax_rate', 'DECIMAL(5,2) DEFAULT 0.00');
  await addColumnIfMissing('invoices', 'dgi_reference', 'VARCHAR(255) DEFAULT NULL');
  await addColumnIfMissing('invoices', 'dgi_status', 'VARCHAR(50) DEFAULT NULL');

  console.log('\n✓ Migration 016 completed');
}

if (require.main === module) {
  up()
    .then(() => process.exit(0))
    .catch((err) => { console.error('✗ Migration failed:', err); process.exit(1); });
}

module.exports = { up };
