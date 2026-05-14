/**
 * Migration 017: Add position column to invoice_items to preserve order.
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

async function up() {
  console.log('→ Migration 017: invoice_items.position\n');

  if (await columnExists('invoice_items', 'position')) {
    console.log('  • already exists, skip');
  } else {
    await db.query(`ALTER TABLE invoice_items ADD COLUMN position INT NOT NULL DEFAULT 0`);
    console.log('  ✓ position INT added');

    // Backfill: order existing rows within each invoice by created_at, id
    const rows = await db.query(
      `SELECT id, invoice_id, created_at FROM invoice_items ORDER BY invoice_id, created_at, id`
    );
    const perInvoice = {};
    for (const r of rows) {
      perInvoice[r.invoice_id] = (perInvoice[r.invoice_id] || 0);
      await db.query('UPDATE invoice_items SET position = ? WHERE id = ?', [perInvoice[r.invoice_id], r.id]);
      perInvoice[r.invoice_id]++;
    }
    console.log(`  ✓ Backfilled ${rows.length} existing rows`);
  }

  console.log('\n✓ Migration 017 completed');
}

if (require.main === module) {
  up().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
}

module.exports = { up };
