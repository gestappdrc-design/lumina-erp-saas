const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

/**
 * Generate a unique license key based on tier
 */
function generateLicenseKey(tier) {
  const prefix = {
    'TRIAL': 'TR',
    'BASIC': 'BS',
    'PRO': 'PR',
    'ENTERPRISE': 'EN'
  }[tier] || 'XX';
  
  const random = crypto.randomBytes(12).toString('hex').toUpperCase();
  return `${prefix}-${random.slice(0, 4)}-${random.slice(4, 8)}-${random.slice(8, 12)}`;
}

/**
 * List all licenses with optional filtering
 */
exports.listLicenses = async (req, res, next) => {
  try {
    // Only ROOT_ADMIN can list licenses
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const status = req.query.status;
    let sql = `
      SELECT l.*, t.name as tenant_name 
      FROM licenses l
      LEFT JOIN tenants t ON l.tenant_id = t.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      sql += ' AND l.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY l.created_at DESC';
    const licenses = await db.query(sql, params);
    
    res.json({
      success: true,
      data: licenses
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get a single license by ID or key
 */
exports.getLicense = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const licenses = await db.query(
      'SELECT * FROM licenses WHERE id = ? OR license_key = ? LIMIT 1',
      [id, id]
    );
    
    if (!licenses || licenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'License not found'
      });
    }
    
    res.json({
      success: true,
      data: licenses[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Generate new licenses
 */
exports.generateLicenses = async (req, res, next) => {
  try {
    // Only ROOT_ADMIN can generate licenses
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const { tier, count, durationMonths } = req.body;
    
    if (!tier || !count || !durationMonths) {
      return res.status(400).json({
        success: false,
        message: 'Tier, count, and durationMonths are required'
      });
    }

    if (count < 1 || count > 100) {
      return res.status(400).json({
        success: false,
        message: 'Count must be between 1 and 100'
      });
    }

    const licenses = [];
    for (let i = 0; i < count; i++) {
      const id = uuidv4();
      const licenseKey = generateLicenseKey(tier);
      
      await db.query(
        `INSERT INTO licenses (id, license_key, tier, duration_months, status) 
         VALUES (?, ?, ?, ?, 'AVAILABLE')`,
        [id, licenseKey, tier, durationMonths]
      );
      
      licenses.push({
        id,
        license_key: licenseKey,
        tier,
        duration_months: durationMonths,
        status: 'AVAILABLE'
      });
    }
    
    res.status(201).json({
      success: true,
      data: licenses,
      message: `${count} license(s) generated successfully`
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Assign a license to a tenant
 */
exports.assignLicense = async (req, res, next) => {
  try {
    // Only ROOT_ADMIN can assign licenses
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const { licenseKey, tenantId } = req.body;
    
    if (!licenseKey || !tenantId) {
      return res.status(400).json({
        success: false,
        message: 'License key and tenant ID are required'
      });
    }

    // Check license exists and is available
    const licenses = await db.query(
      'SELECT * FROM licenses WHERE license_key = ? LIMIT 1',
      [licenseKey]
    );
    
    if (!licenses || licenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'License not found'
      });
    }

    const license = licenses[0];

    if (license.status !== 'AVAILABLE') {
      return res.status(400).json({
        success: false,
        message: `License is ${license.status.toLowerCase()} and cannot be assigned`
      });
    }

    // Check tenant exists
    const tenants = await db.query('SELECT * FROM tenants WHERE id = ? LIMIT 1', [tenantId]);
    if (!tenants || tenants.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    const assignedAt = new Date();
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + license.duration_months);
    
    // Update license
    await db.query(
      `UPDATE licenses 
       SET status = 'ASSIGNED', tenant_id = ?, assigned_at = ?, expires_at = ?
       WHERE license_key = ?`,
      [tenantId, assignedAt, expiresAt, licenseKey]
    );
    
    // Update tenant subscription
    await db.query(
      `UPDATE tenants 
       SET subscription_plan = ?, subscription_expires_at = ?
       WHERE id = ?`,
      [license.tier, expiresAt, tenantId]
    );
    
    res.json({
      success: true,
      message: 'License assigned successfully',
      data: {
        license_key: licenseKey,
        tenant_id: tenantId,
        tier: license.tier,
        expires_at: expiresAt
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Revoke a license
 */
exports.revokeLicense = async (req, res, next) => {
  try {
    // Only ROOT_ADMIN can revoke licenses
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const { id } = req.params;
    
    const licenses = await db.query(
      'SELECT * FROM licenses WHERE id = ? OR license_key = ? LIMIT 1',
      [id, id]
    );
    
    if (!licenses || licenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'License not found'
      });
    }

    const license = licenses[0];

    if (license.status === 'REVOKED') {
      return res.status(400).json({
        success: false,
        message: 'License is already revoked'
      });
    }
    
    // Revoke license
    await db.query(
      `UPDATE licenses 
       SET status = 'REVOKED', tenant_id = NULL, assigned_at = NULL, expires_at = NULL
       WHERE id = ?`,
      [license.id]
    );

    // If was assigned to tenant, update tenant
    if (license.tenant_id) {
      await db.query(
        `UPDATE tenants 
         SET subscription_plan = 'FREE', subscription_expires_at = NULL
         WHERE id = ?`,
        [license.tenant_id]
      );
    }
    
    res.json({
      success: true,
      message: 'License revoked successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a license (only if AVAILABLE or REVOKED)
 */
exports.deleteLicense = async (req, res, next) => {
  try {
    // Only ROOT_ADMIN can delete licenses
    if (req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied - System admin only'
      });
    }

    const { id } = req.params;
    
    const licenses = await db.query(
      'SELECT * FROM licenses WHERE id = ? OR license_key = ? LIMIT 1',
      [id, id]
    );
    
    if (!licenses || licenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'License not found'
      });
    }

    const license = licenses[0];

    if (license.status === 'ASSIGNED') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete an assigned license. Revoke it first.'
      });
    }
    
    await db.query('DELETE FROM licenses WHERE id = ?', [license.id]);
    
    res.json({
      success: true,
      message: 'License deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get license information for the current tenant
 */
exports.getTenantLicense = async (req, res, next) => {
  try {
    const tenantId = req.tenantId;
    
    if (!tenantId) {
      return res.status(400).json({
        success: false,
        message: 'Tenant ID is required'
      });
    }
    
    const licenses = await db.query(`
      SELECT 
        l.*,
        DATEDIFF(l.expires_at, NOW()) as days_remaining,
        CASE
          WHEN l.expires_at IS NULL THEN 'UNLIMITED'
          WHEN l.expires_at < NOW() THEN 'EXPIRED'
          WHEN DATEDIFF(l.expires_at, NOW()) <= 7 THEN 'EXPIRING_SOON'
          ELSE 'ACTIVE'
        END as license_health
      FROM licenses l
      WHERE l.tenant_id = ? AND l.status = 'ASSIGNED'
      ORDER BY l.assigned_at DESC
      LIMIT 1
    `, [tenantId]);
    
    if (!licenses || licenses.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No active license found for this tenant'
      });
    }
    
    res.json({
      success: true,
      data: licenses[0]
    });
  } catch (error) {
    next(error);
  }
};

module.exports = exports;
