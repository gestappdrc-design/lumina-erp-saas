/**
 * Migration 020: Debit notes (notes de débit)
 *
 * A debit note ("note de débit" / "ND") is a corrective invoice issued after
 * a credit note has cancelled the original invoice. It refactures the client
 * with the corrected amount/items. Together with the original invoice and the
 * credit note it forms the standard 3-document correction trail required by
 * DGI/OHADA/IFRS.
 *
 * Changes:
 *   - invoices.type: add DEBIT_NOTE to ENUM
 *   - invoices: add debit_note_of, corrected_by_debit_note_id
 *   - document_settings: add debit_note_prefix, debit_note_counter
 *   - index: idx_debit_note_of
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
  console.log('→ Migration 020: debit notes\n');

  // 1. invoices: linkage columns
  await addColumnIfMissing('invoices', 'debit_note_of',               'VARCHAR(36) NULL');
  await addColumnIfMissing('invoices', 'corrected_by_debit_note_id',  'VARCHAR(36) NULL');

  // 2. Extend invoices.type ENUM to include DEBIT_NOTE
  try {
    await db.query(`
      ALTER TABLE invoices
      MODIFY COLUMN type ENUM('INVOICE','QUOTE','PROFORMA','ORDER','CREDIT_NOTE','DEBIT_NOTE') NOT NULL
    `);
    console.log('  ✓ invoices.type — DEBIT_NOTE added to ENUM');
  } catch (err) {
    console.log('  ℹ invoices.type — could not alter:', err.message);
  }

  // 3. Index for faster debit-note lookups on parent invoice
  try {
    const idx = await db.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices'
      AND INDEX_NAME = 'idx_debit_note_of'
    `);
    if (idx.length === 0) {
      await db.query(`ALTER TABLE invoices ADD INDEX idx_debit_note_of (debit_note_of)`);
      console.log('  ✓ idx_debit_note_of added');
    }
  } catch (err) {
    console.log('  ℹ idx_debit_note_of skipped:', err.message);
  }

  // 4. document_settings: debit-note numbering
  await addColumnIfMissing('document_settings', 'debit_note_prefix',  "VARCHAR(20) DEFAULT 'ND-'");
  await addColumnIfMissing('document_settings', 'debit_note_counter', 'INT DEFAULT 1');

  console.log('\n✓ Migration 020 completed');
}

async function down() {
  console.log('→ Rollback migration 020\n');
  for (const col of ['debit_note_of', 'corrected_by_debit_note_id']) {
    if (await columnExists('invoices', col)) {
      await db.query(`ALTER TABLE invoices DROP COLUMN ${col}`);
      console.log(`  ✓ dropped invoices.${col}`);
    }
  }
  for (const col of ['debit_note_prefix', 'debit_note_counter']) {
    if (await columnExists('document_settings', col)) {
      await db.query(`ALTER TABLE document_settings DROP COLUMN ${col}`);
      console.log(`  ✓ dropped document_settings.${col}`);
    }
  }
  console.log('\n✓ Rollback 020 completed');
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}

module.exports = { up, down };
