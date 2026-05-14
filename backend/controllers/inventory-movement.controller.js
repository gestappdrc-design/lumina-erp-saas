const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Get all inventory movements
exports.listMovements = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const productId = req.query.productId;
    const type = req.query.type; // IN, OUT, ADJUSTMENT
    const limit = parseInt(req.query.limit) || 100;
    
    let sql = `
      SELECT im.*, p.name as product_name, p.sku, u.name as created_by_name
      FROM inventory_movements im
      LEFT JOIN products p ON im.product_id = p.id
      LEFT JOIN users u ON im.created_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND im.tenant_id = ?';
      params.push(tenantId);
    }

    if (productId) {
      sql += ' AND im.product_id = ?';
      params.push(productId);
    }

    if (type) {
      sql += ' AND im.type = ?';
      params.push(type);
    }

    sql += ` ORDER BY im.created_at DESC LIMIT ${limit}`;

    const movements = await db.query(sql, params);
    
    res.json({
      success: true,
      data: movements
    });
  } catch (error) {
    next(error);
  }
};

// Get movement statistics by product
exports.getProductStats = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const tenantId = req.tenantId;

    const stats = await db.query(`
      SELECT 
        product_id,
        SUM(CASE WHEN type = 'IN' THEN quantity ELSE 0 END) as total_in,
        SUM(CASE WHEN type = 'OUT' THEN quantity ELSE 0 END) as total_out,
        SUM(CASE WHEN type = 'IN' THEN quantity ELSE -quantity END) as net_quantity,
        COUNT(*) as total_movements,
        MAX(created_at) as last_movement_date
      FROM inventory_movements
      WHERE product_id = ? AND tenant_id = ?
      GROUP BY product_id
    `, [productId, tenantId]);
    
    res.json({
      success: true,
      data: stats[0] || {
        product_id: productId,
        total_in: 0,
        total_out: 0,
        net_quantity: 0,
        total_movements: 0,
        last_movement_date: null
      }
    });
  } catch (error) {
    next(error);
  }
};

// Get summary for all products
exports.getAllProductsStats = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;

    const stats = await db.query(`
      SELECT 
        im.product_id,
        p.name as product_name,
        p.sku,
        SUM(CASE WHEN im.type = 'IN' THEN im.quantity ELSE 0 END) as total_in,
        SUM(CASE WHEN im.type = 'OUT' THEN im.quantity ELSE 0 END) as total_out,
        SUM(CASE WHEN im.type = 'IN' THEN im.quantity ELSE -im.quantity END) as net_quantity,
        COUNT(*) as total_movements,
        MAX(im.created_at) as last_movement_date
      FROM inventory_movements im
      LEFT JOIN products p ON im.product_id = p.id
      WHERE im.tenant_id = ?
      GROUP BY im.product_id, p.name, p.sku
      ORDER BY p.name ASC
    `, [tenantId]);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
};

// Create manual adjustment
exports.createMovement = async (req, res, next) => {
  try {
    const { productId, type, quantity, reason, unitCost, referenceType, referenceId } = req.body;
    const tenantId = req.tenantId;
    const createdBy = req.user?.id || req.userId || null;

    console.log('🔍 Creating inventory movement:', {
      productId,
      type,
      quantity,
      referenceType,
      referenceId,
      reason,
      createdBy
    });

    if (!productId || !type || !quantity) {
      return res.status(400).json({
        success: false,
        message: 'Product ID, type, and quantity are required'
      });
    }

    if (!['IN', 'OUT', 'ADJUSTMENT'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Type must be IN, OUT, or ADJUSTMENT'
      });
    }

    const movementId = uuidv4();
    await db.query(
      `INSERT INTO inventory_movements 
       (id, product_id, type, quantity, reference_type, reference_id, reason, unit_cost, created_by, tenant_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [movementId, productId, type, Math.abs(quantity), referenceType || 'MANUAL', referenceId || null, reason || null, unitCost || null, createdBy, tenantId]
    );

    console.log('✅ Inventory movement created, updating product stock...');

    // Update product stock_quantity
    const multiplier = type === 'IN' ? 1 : -1;
    const updateResult = await db.query(
      `UPDATE products 
       SET stock_quantity = stock_quantity + ?
       WHERE id = ? AND tenant_id = ?`,
      [Math.abs(quantity) * multiplier, productId, tenantId]
    );

    console.log('✅ Product stock updated:', {
      productId,
      change: Math.abs(quantity) * multiplier,
      affectedRows: updateResult.affectedRows
    });

    const movement = await db.query(
      'SELECT * FROM inventory_movements WHERE id = ?',
      [movementId]
    );

    res.json({
      success: true,
      data: movement[0]
    });
  } catch (error) {
    console.error('❌ Error creating movement:', error);
    next(error);
  }
};

module.exports = exports;
