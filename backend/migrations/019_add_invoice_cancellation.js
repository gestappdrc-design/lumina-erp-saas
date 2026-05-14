/**
 * Migration 019: Invoice cancellation & credit note system
 *
 * Implements industry-standard invoice cancellation:
 *   - VOID  : for unpaid/non-fiscalized invoices (marks CANCELLED + audit trail)
 *   - CREDIT NOTE : for paid or DGI-declared invoices (creates a mirror "avoir")
 *
 * Changes:
 *   - invoices: add voided_at, void_reason, voided_by, credit_note_of,
 *               cancelled_by_credit_note_id
 *   - invoices.type: add CREDIT_NOTE
 *   - document_settings: add credit_note_prefix, credit_note_counter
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
  console.log(`  ✓ ${table}.${column} — added`);
}

async function up() {
  console.log('→ Migration 019: invoice cancellation & credit notes\n');

  // 1. invoices: audit & linkage columns
  await addColumnIfMissing('invoices', 'voided_at',                  'DATETIME NULL');
  await addColumnIfMissing('invoices', 'void_reason',                'TEXT NULL');
  await addColumnIfMissing('invoices', 'voided_by',                  'VARCHAR(36) NULL');
  await addColumnIfMissing('invoices', 'credit_note_of',             'VARCHAR(36) NULL');
  await addColumnIfMissing('invoices', 'cancelled_by_credit_note_id','VARCHAR(36) NULL');

  // 2. Extend invoices.type ENUM to include CREDIT_NOTE
  try {
    await db.query(`
      ALTER TABLE invoices
      MODIFY COLUMN type ENUM('INVOICE','QUOTE','PROFORMA','ORDER','CREDIT_NOTE') NOT NULL
    `);
    console.log('  ✓ invoices.type — CREDIT_NOTE added to ENUM');
  } catch (err) {
    console.log('  ℹ invoices.type — could not alter:', err.message);
  }

  // 3. Index for faster credit-note lookups on parent invoice
  try {
    const idx = await db.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices'
      AND INDEX_NAME = 'idx_credit_note_of'
    `);
    if (idx.length === 0) {
      await db.query(`ALTER TABLE invoices ADD INDEX idx_credit_note_of (credit_note_of)`);
      console.log('  ✓ idx_credit_note_of added');
    }
  } catch (err) {
    console.log('  ℹ idx_credit_note_of skipped:', err.message);
  }

  // 4. document_settings: credit-note numbering
  await addColumnIfMissing('document_settings', 'credit_note_prefix',  "VARCHAR(20) DEFAULT 'AV-'");
  await addColumnIfMissing('document_settings', 'credit_note_counter', 'INT DEFAULT 1');

  console.log('\n✓ Migration 019 completed');
}

async function down() {
  console.log('→ Rollback migration 019\n');
  for (const col of ['voided_at','void_reason','voided_by','credit_note_of','cancelled_by_credit_note_id']) {
    if (await columnExists('invoices', col)) {
      await db.query(`ALTER TABLE invoices DROP COLUMN ${col}`);
      console.log(`  ✓ dropped invoices.${col}`);
    }
  }
  for (const col of ['credit_note_prefix','credit_note_counter']) {
    if (await columnExists('document_settings', col)) {
      await db.query(`ALTER TABLE document_settings DROP COLUMN ${col}`);
      console.log(`  ✓ dropped document_settings.${col}`);
    }
  }
  console.log('\n✓ Rollback 019 completed');
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}

module.exports = { up, down };
