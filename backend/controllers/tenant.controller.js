const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Get current user's tenant
exports.getMyTenant = async (req, res, next) => {
  try {
    // Users must be authenticated and belong to a tenant
    if (!req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'No tenant associated with this user'
      });
    }

    const tenants = await db.query(`
      SELECT t.*, 
             l.license_key, 
             l.tier as license_tier, 
             l.status as license_status,
             l.expires_at as license_expires_at,
             l.assigned_at as license_assigned_at,
             l.duration_months as license_duration_months,
             DATEDIFF(l.expires_at, NOW()) as license_days_remaining
      FROM tenants t
      LEFT JOIN licenses l ON t.id = l.tenant_id AND l.status = 'ASSIGNED'
      WHERE t.id = ? 
      LIMIT 1
    `, [req.tenantId]);

    if (!tenants || tenants.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    res.json({
      success: true,
      data: tenants[0]
    });
  } catch (error) {
    next(error);
  }
};

// List tenants (system admin only)
exports.listTenants = async (req, res, next) => {
  try {
    // Only system admins (no tenantId) can list all tenants
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const is_active = req.query.is_active;
    
    let sql = `
      SELECT t.*, 
             l.license_key, 
             l.tier as license_tier, 
             l.status as license_status,
             l.expires_at as license_expires_at,
             l.assigned_at as license_assigned_at,
             l.duration_months as license_duration_months,
             DATEDIFF(l.expires_at, NOW()) as license_days_remaining
      FROM tenants t
      LEFT JOIN licenses l ON t.id = l.tenant_id AND l.status = 'ASSIGNED'
      WHERE 1=1
    `;
    const params = [];

    if (is_active !== undefined) {
      sql += ' AND t.is_active = ?';
      params.push(is_active);
    }

    sql += ' ORDER BY t.name ASC';

    const tenants = await db.query(sql, params);
    
    res.json({
      success: true,
      data: tenants
    });
  } catch (error) {
    next(error);
  }
};

// Get tenant by ID
exports.getTenantById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Users can only see their own tenant
    if (req.tenantId && req.tenantId !== id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const tenants = await db.query(`
      SELECT t.*, 
             l.license_key, 
             l.tier as license_tier, 
             l.status as license_status,
             l.expires_at as license_expires_at,
             l.assigned_at as license_assigned_at,
             l.duration_months as license_duration_months,
             DATEDIFF(l.expires_at, NOW()) as license_days_remaining
      FROM tenants t
      LEFT JOIN licenses l ON t.id = l.tenant_id AND l.status = 'ASSIGNED'
      WHERE t.id = ? 
      LIMIT 1
    `, [id]);

    if (!tenants || tenants.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    res.json({
      success: true,
      data: tenants[0]
    });
  } catch (error) {
    next(error);
  }
};

// Create tenant (system admin only)
exports.createTenant = async (req, res, next) => {
  try {
    // Only system admins can create tenants
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const { name, slug, email, phone, address, logo_url, is_active, subscription_plan, subscription_expires_at } = req.body;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Name is required'
      });
    }

    const tenantSlug = slug || name.toLowerCase().replace(/\s+/g, '-');

    // Vérifier si un tenant avec le même nom ou slug existe déjà
    const existing = await db.query(
      'SELECT id FROM tenants WHERE name = ? OR slug = ?',
      [name, tenantSlug]
    );
    if (existing && existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: `Un tenant avec le nom "${name}" ou le slug "${tenantSlug}" existe déjà`
      });
    }

    const id = uuidv4();
    
    await db.query(
      `INSERT INTO tenants (id, name, slug, email, phone, address, logo_url, is_active, subscription_plan, subscription_expires_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, 
        name, 
        tenantSlug, 
        email || null,
        phone || null,
        address || null,
        logo_url || null,
        is_active !== undefined ? is_active : 1, 
        subscription_plan || 'FREE', 
        subscription_expires_at || null
      ]
    );

    // Auto-initialize document_settings for the new tenant
    const docSettingsId = uuidv4();
    await db.query(
      `INSERT INTO document_settings (id, tenant_id, invoice_prefix, quote_prefix, order_prefix, expense_prefix, invoice_counter, quote_counter, order_counter, expense_counter, default_currency, default_tax_rate, template_style)
       VALUES (?, ?, 'INV-', 'QT-', 'CMD-', 'EXP-', 1, 1, 1, 1, 'USD', 0.00, 'MODERN_ORANGE')`,
      [docSettingsId, id]
    );

    // Auto-initialize company_settings for the new tenant
    const compSettingsId = uuidv4();
    await db.query(
      `INSERT INTO company_settings (id, tenant_id, name, email)
       VALUES (?, ?, ?, ?)`,
      [compSettingsId, id, name, email || null]
    );

    const created = await db.query('SELECT * FROM tenants WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update tenant
exports.updateTenant = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, slug, email, phone, address, logo_url, is_active, subscription_plan, subscription_expires_at } = req.body;

    // Only system admins or the tenant itself can update
    if (req.tenantId && req.tenantId !== id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const existing = await db.query('SELECT * FROM tenants WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    // Regular tenants can't change is_active or subscription
    let updateIsActive = is_active !== undefined ? is_active : existing[0].is_active;
    let updateSubPlan = subscription_plan || existing[0].subscription_plan;
    let updateSubExpires = subscription_expires_at !== undefined ? subscription_expires_at : existing[0].subscription_expires_at;

    if (req.tenantId) {
      // Tenant can't modify these fields
      updateIsActive = existing[0].is_active;
      updateSubPlan = existing[0].subscription_plan;
      updateSubExpires = existing[0].subscription_expires_at;
    }

    await db.query(
      `UPDATE tenants 
       SET name = ?, slug = ?, email = ?, phone = ?, address = ?, logo_url = ?, is_active = ?, subscription_plan = ?, subscription_expires_at = ?
       WHERE id = ?`,
      [
        name || existing[0].name,
        slug !== undefined ? slug : existing[0].slug,
        email !== undefined ? email : existing[0].email,
        phone !== undefined ? phone : existing[0].phone,
        address !== undefined ? address : existing[0].address,
        logo_url !== undefined ? logo_url : existing[0].logo_url,
        updateIsActive,
        updateSubPlan,
        updateSubExpires,
        id
      ]
    );

    const updated = await db.query('SELECT * FROM tenants WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete tenant (system admin only)
exports.deleteTenant = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Only system admins can delete tenants
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const existing = await db.query('SELECT * FROM tenants WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }

    await db.query('DELETE FROM tenants WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Tenant deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
