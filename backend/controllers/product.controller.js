const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List products (with tenant filtering and stock info)
exports.listProducts = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const category = req.query.category;
    const inStock = req.query.inStock === 'true';
    
    let sql = `
      SELECT p.*
      FROM products p
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND p.tenant_id = ?';
      params.push(tenantId);
    }

    if (category) {
      sql += ' AND p.category = ?';
      params.push(category);
    }

    sql += ' ORDER BY p.name ASC LIMIT ? OFFSET ?';
    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    params.push(limit, offset);

    const products = await db.query(sql, params);
    
    res.json({
      success: true,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

// Get product by ID
exports.getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const products = await db.query(
      `SELECT p.* 
       FROM products p
       WHERE p.id = ?
       LIMIT 1`,
      [id]
    );

    if (!products || products.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    const product = products[0];

    // Validate tenant access
    if (req.tenantId && product.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    next(error);
  }
};

// Create product
exports.createProduct = async (req, res, next) => {
  try {
    const { tenantId, name, description, sku, category, price, unitPrice, cost, costPrice, currency, taxRate, stockQuantity, minStockLevel, isActive } = req.body;
    const finalPrice = unitPrice || price || 0; // Accept both 'price' and 'unitPrice' for compatibility
    const finalCost = costPrice || cost || 0; // Accept both 'cost' and 'costPrice' for compatibility

    console.log('🔍 BACKEND DEBUG - Received Product Data:');
    console.log('  stockQuantity:', stockQuantity, 'type:', typeof stockQuantity);
    console.log('  minStockLevel:', minStockLevel, 'type:', typeof minStockLevel);
    console.log('  Full body:', JSON.stringify(req.body, null, 2));

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Product name is required'
      });
    }
    
    if (finalPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'Price must be a positive number'
      });
    }

    const id = uuidv4();
    
    await db.query(
      `INSERT INTO products (id, tenant_id, name, description, sku, category, unit_price, cost_price, currency, tax_rate, stock_quantity, min_stock_level, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, 
        tenantId || req.tenantId, 
        name, 
        description || null, 
        sku || null, 
        category || null, 
        finalPrice, 
        finalCost, 
        currency || 'USD',
        taxRate || 0, 
        stockQuantity || 0,
        minStockLevel || 0,
        isActive !== undefined ? isActive : true
      ]
    );

    // 📦 Create initial IN movement if product has stock > 0
    const initialStock = parseInt(stockQuantity) || 0;
    if (initialStock > 0) {
      const movementId = uuidv4();
      await db.query(
        `INSERT INTO inventory_movements 
         (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, created_by)
         VALUES (?, ?, ?, 'IN', ?, ?, ?, 'INITIAL', ?, ?)`,
        [
          movementId,
          tenantId || req.tenantId,
          id,
          initialStock,
          `INIT-${name}`,
          'Stock initial du produit',
          id,
          req.user?.id || null
        ]
      );
      console.log(`📦 Initial stock movement created: +${initialStock} for ${name}`);
    }

    const created = await db.query('SELECT * FROM products WHERE id = ?', [id]);
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update product
exports.updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, sku, category, price, unitPrice, cost, costPrice, currency, taxRate, stockQuantity, minStockLevel, isActive } = req.body;
    const finalPrice = unitPrice || price; // Accept both for compatibility
    const finalCost = costPrice || cost; // Accept both for compatibility

    console.log('🔍 BACKEND DEBUG - UPDATE Product Data:');
    console.log('  stockQuantity:', stockQuantity, 'type:', typeof stockQuantity);
    console.log('  minStockLevel:', minStockLevel, 'type:', typeof minStockLevel);
    console.log('  Full body:', JSON.stringify(req.body, null, 2));

    // Check if product exists and validate tenant access
    const existing = await db.query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    const sqlParams = [
      name || existing[0].name,
      description !== undefined ? description : existing[0].description,
      sku !== undefined ? sku : existing[0].sku,
      category !== undefined ? category : existing[0].category,
      finalPrice !== undefined ? finalPrice : existing[0].unit_price,
      finalCost !== undefined ? finalCost : existing[0].cost_price,
      currency || existing[0].currency,
      taxRate !== undefined ? taxRate : existing[0].tax_rate,
      stockQuantity !== undefined ? stockQuantity : existing[0].stock_quantity,
      minStockLevel !== undefined ? minStockLevel : existing[0].min_stock_level,
      isActive !== undefined ? isActive : existing[0].is_active,
      id
    ];
    
    console.log('🔍 SQL PARAMS - stock_quantity value:', sqlParams[8], 'type:', typeof sqlParams[8]);
    
    await db.query(
      `UPDATE products 
       SET name = ?, description = ?, sku = ?, category = ?, unit_price = ?, cost_price = ?, currency = ?, tax_rate = ?, stock_quantity = ?, min_stock_level = ?, is_active = ?
       WHERE id = ?`,
      sqlParams
    );

    // 📦 Create adjustment movement if stock_quantity changed manually
    if (stockQuantity !== undefined) {
      const oldStock = parseInt(existing[0].stock_quantity) || 0;
      const newStock = parseInt(stockQuantity) || 0;
      const diff = newStock - oldStock;
      
      if (diff !== 0) {
        const movementId = uuidv4();
        const movType = diff > 0 ? 'IN' : 'OUT';
        await db.query(
          `INSERT INTO inventory_movements 
           (id, tenant_id, product_id, type, quantity, reference, reason, reference_type, reference_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ADJUSTMENT', ?, ?)`,
          [
            movementId,
            existing[0].tenant_id,
            id,
            movType,
            Math.abs(diff),
            `ADJ-${existing[0].name}`,
            `Ajustement manuel du stock (${oldStock} → ${newStock})`,
            id,
            req.user?.id || null
          ]
        );
        console.log(`📦 Stock adjustment movement: ${movType} ${Math.abs(diff)} for ${existing[0].name}`);
      }
    }

    const updated = await db.query('SELECT * FROM products WHERE id = ?', [id]);
    
    console.log('🔍 PRODUCT FROM DB after UPDATE:');
    console.log('  stock_quantity:', updated[0].stock_quantity, 'type:', typeof updated[0].stock_quantity);
    console.log('  min_stock_level:', updated[0].min_stock_level);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete product
exports.deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if product exists and validate tenant access
    const existing = await db.query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query('DELETE FROM products WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
