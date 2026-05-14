const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Get company settings
exports.getCompanySettings = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const settings = await db.query(
      'SELECT * FROM company_settings WHERE tenant_id = ? LIMIT 1',
      [tenantId]
    );

    if (!settings || settings.length === 0) {
      return res.json({
        success: true,
        data: null
      });
    }

    res.json({
      success: true,
      data: settings[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update company settings
exports.updateCompanySettings = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const { 
      name, address, phone, email, logoUrl,
      rccm, idNat, nif, tvaNum, capitalSocial, bankReference
    } = req.body;

    // Check if settings exist
    const existing = await db.query(
      'SELECT * FROM company_settings WHERE tenant_id = ? LIMIT 1',
      [tenantId]
    );

    if (!existing || existing.length === 0) {
      // Create new settings
      const id = uuidv4();
      await db.query(
        `INSERT INTO company_settings (
          id, tenant_id, name, address, phone, email, logo_url,
          rccm, id_nat, nif, tva_num, capital_social, bank_reference
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, tenantId, name, 
          address || null, phone || null, email || null, logoUrl || null,
          rccm || null, idNat || null, nif || null, tvaNum || null, 
          capitalSocial || null, bankReference || null
        ]
      );

      const created = await db.query('SELECT * FROM company_settings WHERE id = ?', [id]);
      return res.json({
        success: true,
        data: created[0]
      });
    }

    // Update existing settings
    await db.query(
      `UPDATE company_settings 
       SET name = ?, address = ?, phone = ?, email = ?, logo_url = ?,
           rccm = ?, id_nat = ?, nif = ?, tva_num = ?, 
           capital_social = ?, bank_reference = ?
       WHERE tenant_id = ?`,
      [
        name || existing[0].name,
        address !== undefined ? address : existing[0].address,
        phone !== undefined ? phone : existing[0].phone,
        email !== undefined ? email : existing[0].email,
        logoUrl !== undefined ? logoUrl : existing[0].logo_url,
        rccm !== undefined ? rccm : existing[0].rccm,
        idNat !== undefined ? idNat : existing[0].id_nat,
        nif !== undefined ? nif : existing[0].nif,
        tvaNum !== undefined ? tvaNum : existing[0].tva_num,
        capitalSocial !== undefined ? capitalSocial : existing[0].capital_social,
        bankReference !== undefined ? bankReference : existing[0].bank_reference,
        tenantId
      ]
    );

    const updated = await db.query('SELECT * FROM company_settings WHERE tenant_id = ?', [tenantId]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Get document settings
exports.getDocumentSettings = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const settings = await db.query(
      'SELECT * FROM document_settings WHERE tenant_id = ? LIMIT 1',
      [tenantId]
    );

    if (!settings || settings.length === 0) {
      return res.json({
        success: true,
        data: null
      });
    }

    res.json({
      success: true,
      data: settings[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update document settings
exports.updateDocumentSettings = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;

    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }

    const { 
      invoicePrefix, 
      invoiceCounter,
      quotePrefix, 
      quoteCounter,
      orderPrefix,
      orderCounter,
      deliveryNotePrefix,
      deliveryNoteCounter,
      primaryColor,
      showTaxColumn,
      showDiscountColumn,
      footerNotes
    } = req.body;

    // Check if settings exist
    const existing = await db.query(
      'SELECT * FROM document_settings WHERE tenant_id = ? LIMIT 1',
      [tenantId]
    );

    if (!existing || existing.length === 0) {
      // Create new settings
      const id = uuidv4();
      await db.query(
        `INSERT INTO document_settings (
          id, tenant_id, 
          invoice_prefix, invoice_counter,
          quote_prefix, quote_counter, 
          order_prefix, order_counter,
          delivery_note_prefix, delivery_note_counter,
          primary_color, show_tax_column, show_discount_column, footer_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, tenantId, 
          invoicePrefix || 'INV-', invoiceCounter || 1,
          quotePrefix || 'QT-', quoteCounter || 1,
          orderPrefix || 'PO-', orderCounter || 1,
          deliveryNotePrefix || 'DN-', deliveryNoteCounter || 1,
          primaryColor || '#EA410C',
          showTaxColumn !== undefined ? showTaxColumn : true,
          showDiscountColumn !== undefined ? showDiscountColumn : true,
          footerNotes || null
        ]
      );

      const created = await db.query('SELECT * FROM document_settings WHERE id = ?', [id]);
      return res.json({
        success: true,
        data: created[0]
      });
    }

    // Update existing settings
    await db.query(
      `UPDATE document_settings 
       SET invoice_prefix = ?, invoice_counter = ?,
           quote_prefix = ?, quote_counter = ?,
           order_prefix = ?, order_counter = ?,
           delivery_note_prefix = ?, delivery_note_counter = ?,
           primary_color = ?, show_tax_column = ?, 
           show_discount_column = ?, footer_notes = ?
       WHERE tenant_id = ?`,
      [
        invoicePrefix !== undefined ? invoicePrefix : existing[0].invoice_prefix,
        invoiceCounter !== undefined ? invoiceCounter : existing[0].invoice_counter,
        quotePrefix !== undefined ? quotePrefix : existing[0].quote_prefix,
        quoteCounter !== undefined ? quoteCounter : existing[0].quote_counter,
        orderPrefix !== undefined ? orderPrefix : existing[0].order_prefix,
        orderCounter !== undefined ? orderCounter : existing[0].order_counter,
        deliveryNotePrefix !== undefined ? deliveryNotePrefix : existing[0].delivery_note_prefix,
        deliveryNoteCounter !== undefined ? deliveryNoteCounter : existing[0].delivery_note_counter,
        primaryColor !== undefined ? primaryColor : existing[0].primary_color,
        showTaxColumn !== undefined ? showTaxColumn : existing[0].show_tax_column,
        showDiscountColumn !== undefined ? showDiscountColumn : existing[0].show_discount_column,
        footerNotes !== undefined ? footerNotes : existing[0].footer_notes,
        tenantId
      ]
    );

    const updated = await db.query('SELECT * FROM document_settings WHERE tenant_id = ?', [tenantId]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};
