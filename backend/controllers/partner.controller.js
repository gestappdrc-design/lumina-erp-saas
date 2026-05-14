const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Helper to convert DB snake_case to camelCase
const toCamelCase = (partner) => {
  if (!partner) return null;
  return {
    ...partner,
    tenantId: partner.tenant_id,
    taxId: partner.tax_id,
    // Keep both for compatibility
    tenant_id: partner.tenant_id,
    tax_id: partner.tax_id
  };
};

// List partners (with tenant filtering)
exports.listPartners = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const type = req.query.type; // CLIENT or SUPPLIER
    
    let sql = 'SELECT * FROM partners WHERE 1=1';
    const params = [];

    if (tenantId) {
      sql += ' AND tenant_id = ?';
      params.push(tenantId);
    }

    if (type) {
      sql += ' AND type = ?';
      params.push(type);
    }

    sql += ' ORDER BY name ASC LIMIT ? OFFSET ?';
    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    params.push(limit, offset);

    const partners = await db.query(sql, params);
    
    res.json({
      success: true,
      data: partners.map(toCamelCase)
    });
  } catch (error) {
    next(error);
  }
};

// Get partner by ID
exports.getPartnerById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const partners = await db.query(
      'SELECT * FROM partners WHERE id = ? LIMIT 1',
      [id]
    );

    if (!partners || partners.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Partner not found'
      });
    }

    const partner = partners[0];

    // Validate tenant access
    if (req.tenantId && partner.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: toCamelCase(partner)
    });
  } catch (error) {
    next(error);
  }
};

// Create partner
exports.createPartner = async (req, res, next) => {
  try {
    const { tenantId, type, name, email, phone, address, taxId, paymentTerms, notes } = req.body;

    if (!name || !type) {
      return res.status(400).json({
        success: false,
        message: 'Name and type are required'
      });
    }

    const id = uuidv4();
    
    await db.query(
      `INSERT INTO partners (id, tenant_id, type, name, email, phone, address, tax_id, payment_terms, notes, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [id, tenantId || req.tenantId, type, name, email || null, phone || null, address || null, taxId || null, paymentTerms || null, notes || null]
    );

    const created = await db.query('SELECT * FROM partners WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: toCamelCase(created[0])
    });
  } catch (error) {
    next(error);
  }
};

// Update partner
exports.updatePartner = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { type, name, email, phone, address, taxId, paymentTerms, notes, isActive } = req.body;

    // Check if partner exists and validate tenant access
    const existing = await db.query('SELECT * FROM partners WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Partner not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query(
      `UPDATE partners 
       SET type = ?, name = ?, email = ?, phone = ?, address = ?, tax_id = ?, payment_terms = ?, notes = ?, is_active = ?
       WHERE id = ?`,
      [
        type || existing[0].type,
        name || existing[0].name,
        email !== undefined ? email : existing[0].email,
        phone !== undefined ? phone : existing[0].phone,
        address !== undefined ? address : existing[0].address,
        taxId !== undefined ? taxId : existing[0].tax_id,
        paymentTerms !== undefined ? paymentTerms : existing[0].payment_terms,
        notes !== undefined ? notes : existing[0].notes,
        isActive !== undefined ? isActive : existing[0].is_active,
        id
      ]
    );

    const updated = await db.query('SELECT * FROM partners WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: toCamelCase(updated[0])
    });
  } catch (error) {
    next(error);
  }
};

// Delete partner
exports.deletePartner = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if partner exists and validate tenant access
    const existing = await db.query('SELECT * FROM partners WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Partner not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query('DELETE FROM partners WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Partner deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
