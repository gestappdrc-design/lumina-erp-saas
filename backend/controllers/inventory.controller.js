const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List inventory items
exports.listInventory = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const productId = req.query.productId;
    
    let sql = `
      SELECT i.*, p.name as product_name, p.sku, p.unit,
             COALESCE(SUM(CASE WHEN im.type = 'IN' THEN im.quantity ELSE -im.quantity END), 0) as current_stock
      FROM inventory i
      LEFT JOIN products p ON i.product_id = p.id
      LEFT JOIN inventory_movements im ON im.product_id = i.product_id AND im.tenant_id = i.tenant_id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND i.tenant_id = ?';
      params.push(tenantId);
    }

    if (productId) {
      sql += ' AND i.product_id = ?';
      params.push(productId);
    }

    sql += ' GROUP BY i.id ORDER BY p.name ASC';

    const inventory = await db.query(sql, params);
    
    res.json({
      success: true,
      data: inventory
    });
  } catch (error) {
    next(error);
  }
};

// Get inventory by ID
exports.getInventoryById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const inventory = await db.query(
      `SELECT i.*, p.name as product_name, p.sku, p.unit,
              COALESCE(SUM(CASE WHEN im.type = 'IN' THEN im.quantity ELSE -im.quantity END), 0) as current_stock
       FROM inventory i
       LEFT JOIN products p ON i.product_id = p.id
       LEFT JOIN inventory_movements im ON im.product_id = i.product_id AND im.tenant_id = i.tenant_id
       WHERE i.id = ?
       GROUP BY i.id
       LIMIT 1`,
      [id]
    );

    if (!inventory || inventory.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inventory not found'
      });
    }

    if (req.tenantId && inventory[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Get movement history
    const movements = await db.query(
      'SELECT * FROM inventory_movements WHERE product_id = ? ORDER BY created_at DESC',
      [inventory[0].product_id]
    );

    res.json({
      success: true,
      data: { ...inventory[0], movements }
    });
  } catch (error) {
    next(error);
  }
};

// Create inventory
exports.createInventory = async (req, res, next) => {
  try {
    const { tenantId, productId, location, minStock, maxStock } = req.body;

    if (!productId) {
      return res.status(400).json({
        success: false,
        message: 'Product ID is required'
      });
    }

    const id = uuidv4();
    
    await db.query(
      `INSERT INTO inventory (id, tenant_id, product_id, location, min_stock, max_stock) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, tenantId || req.tenantId, productId, location || null, minStock || 0, maxStock || null]
    );

    const created = await db.query('SELECT * FROM inventory WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update inventory
exports.updateInventory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { location, minStock, maxStock } = req.body;

    const existing = await db.query('SELECT * FROM inventory WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inventory not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query(
      `UPDATE inventory SET location = ?, min_stock = ?, max_stock = ? WHERE id = ?`,
      [
        location !== undefined ? location : existing[0].location,
        minStock !== undefined ? minStock : existing[0].min_stock,
        maxStock !== undefined ? maxStock : existing[0].max_stock,
        id
      ]
    );

    const updated = await db.query('SELECT * FROM inventory WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Add inventory movement (IN/OUT)
exports.addMovement = async (req, res, next) => {
  try {
    const { inventoryId, type, quantity, reference, notes } = req.body;

    if (!inventoryId || !type || !quantity) {
      return res.status(400).json({
        success: false,
        message: 'Inventory ID, type and quantity are required'
      });
    }

    // Verify inventory exists and tenant access
    const inventory = await db.query('SELECT * FROM inventory WHERE id = ? LIMIT 1', [inventoryId]);
    
    if (!inventory || inventory.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inventory not found'
      });
    }

    if (req.tenantId && inventory[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const movementId = uuidv4();
    
    await db.query(
      `INSERT INTO inventory_movements (id, inventory_id, type, quantity, reference, notes, movement_date) 
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [movementId, inventoryId, type, quantity, reference || null, notes || null]
    );

    const created = await db.query('SELECT * FROM inventory_movements WHERE id = ?', [movementId]);
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete inventory
exports.deleteInventory = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM inventory WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inventory not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Delete movements first
    await db.query('DELETE FROM inventory_movements WHERE inventory_id = ?', [id]);
    await db.query('DELETE FROM inventory WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Inventory deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
