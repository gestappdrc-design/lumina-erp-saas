const db = require('../config/database');

const InvoiceModel = {
  async findAll(tenantId = null) {
    if (tenantId) {
      return db.query('SELECT * FROM invoices WHERE tenant_id = ?', [tenantId]);
    }
    return db.query('SELECT * FROM invoices LIMIT 100');
  },

  async findById(id) {
    const rows = await db.query('SELECT * FROM invoices WHERE id = ? LIMIT 1', [id]);
    return rows[0] || null;
  },

  async findItems(invoiceId) {
    return db.query('SELECT * FROM invoice_items WHERE invoice_id = ?', [invoiceId]);
  }
};

module.exports = InvoiceModel;
