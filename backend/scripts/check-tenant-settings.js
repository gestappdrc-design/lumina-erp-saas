const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

(async () => {
  try {
    const tenants = await db.query('SELECT id, name, email FROM tenants');
    console.log('=== TENANTS ===');
    tenants.forEach(t => console.log(t.id, t.name));

    const ds = await db.query('SELECT id, tenant_id FROM document_settings');
    console.log('\n=== DOCUMENT_SETTINGS ===');
    ds.forEach(d => console.log(d.id, d.tenant_id));

    const cs = await db.query('SELECT id, tenant_id, name FROM company_settings');
    console.log('\n=== COMPANY_SETTINGS ===');
    cs.forEach(c => console.log(c.id, c.tenant_id, c.name));

    const dsIds = ds.map(d => d.tenant_id);
    const csIds = cs.map(c => c.tenant_id);

    const missingDS = tenants.filter(t => dsIds.indexOf(t.id) === -1);
    const missingCS = tenants.filter(t => csIds.indexOf(t.id) === -1);

    console.log('\n=== MISSING DOCUMENT_SETTINGS ===');
    if (missingDS.length === 0) {
      console.log('None - all tenants have document_settings');
    } else {
      for (const t of missingDS) {
        console.log('FIXING:', t.id, t.name);
        const docId = uuidv4();
        await db.query(
          `INSERT INTO document_settings (id, tenant_id, invoice_prefix, quote_prefix, order_prefix, expense_prefix, invoice_counter, quote_counter, order_counter, expense_counter, default_currency, default_tax_rate, template_style)
           VALUES (?, ?, 'INV-', 'QT-', 'CMD-', 'EXP-', 1, 1, 1, 1, 'USD', 0.00, 'MODERN_ORANGE')`,
          [docId, t.id]
        );
        console.log('  -> document_settings created');
      }
    }

    console.log('\n=== MISSING COMPANY_SETTINGS ===');
    if (missingCS.length === 0) {
      console.log('None - all tenants have company_settings');
    } else {
      for (const t of missingCS) {
        console.log('FIXING:', t.id, t.name);
        const compId = uuidv4();
        await db.query(
          `INSERT INTO company_settings (id, tenant_id, name, email)
           VALUES (?, ?, ?, ?)`,
          [compId, t.id, t.name, t.email || null]
        );
        console.log('  -> company_settings created');
      }
    }

    console.log('\nDone.');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
})();
