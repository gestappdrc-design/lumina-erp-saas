const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// List delivery notes
exports.listDeliveryNotes = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const invoiceId = req.query.invoiceId;
    const status = req.query.status;
    
    let sql = `
      SELECT dn.*, i.reference as invoice_reference, p.name as partner_name
      FROM delivery_notes dn
      LEFT JOIN invoices i ON dn.invoice_id = i.id
      LEFT JOIN partners p ON dn.partner_id = p.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND dn.tenant_id = ?';
      params.push(tenantId);
    }

    if (invoiceId) {
      sql += ' AND dn.invoice_id = ?';
      params.push(invoiceId);
    }

    if (status) {
      sql += ' AND dn.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY dn.delivery_date DESC, dn.created_at DESC';

    const deliveryNotes = await db.query(sql, params);
    
    // Load items for each delivery note
    for (const deliveryNote of deliveryNotes) {
      const items = await db.query(
        `SELECT dni.*, p.name as product_name, p.unit_price, p.currency
         FROM delivery_note_items dni
         LEFT JOIN products p ON dni.product_id = p.id
         WHERE dni.delivery_note_id = ?`,
        [deliveryNote.id]
      );
      deliveryNote.items = items;
    }
    
    res.json({
      success: true,
      data: deliveryNotes
    });
  } catch (error) {
    next(error);
  }
};

// Get delivery note by ID with items
exports.getDeliveryNoteById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const deliveryNotes = await db.query(
      `SELECT dn.*, i.reference as invoice_reference, p.name as partner_name
       FROM delivery_notes dn
       LEFT JOIN invoices i ON dn.invoice_id = i.id
       LEFT JOIN partners p ON dn.partner_id = p.id
       WHERE dn.id = ?
       LIMIT 1`,
      [id]
    );

    if (!deliveryNotes || deliveryNotes.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Delivery note not found'
      });
    }

    const deliveryNote = deliveryNotes[0];

    if (req.tenantId && deliveryNote.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Get items
    const items = await db.query(
      `SELECT dni.*, p.name as product_name
       FROM delivery_note_items dni
       LEFT JOIN products p ON dni.product_id = p.id
       WHERE dni.delivery_note_id = ?`,
      [id]
    );

    res.json({
      success: true,
      data: { ...deliveryNote, items }
    });
  } catch (error) {
    next(error);
  }
};

// Create delivery note with items
exports.createDeliveryNote = async (req, res, next) => {
  try {
    const { 
      tenantId, invoiceId, partnerId, reference, deliveryDate, deliveryAddress, 
      status, notes, items,
      recipientName, recipientPhone,
      driverName, driverPhone, vehicleNumber
    } = req.body;

    if (!partnerId || !deliveryDate) {
      return res.status(400).json({
        success: false,
        message: 'Partner ID and delivery date are required'
      });
    }

    const deliveryNoteId = uuidv4();
    
    await db.query(
      `INSERT INTO delivery_notes (
        id, tenant_id, invoice_id, partner_id, reference, delivery_date, delivery_address, 
        recipient_name, recipient_phone,
        driver_name, driver_phone, vehicle_number,
        status, notes
      ) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        deliveryNoteId, 
        tenantId || req.tenantId, 
        invoiceId || null, 
        partnerId, 
        reference || `DN-${Date.now()}`, 
        deliveryDate, 
        deliveryAddress || null,
        recipientName || null,
        recipientPhone || null,
        driverName || null,
        driverPhone || null,
        vehicleNumber || null,
        status || 'PENDING', 
        notes || null
      ]
    );

    // Insert items if provided
    if (items && items.length > 0) {
      for (const item of items) {
        const itemId = uuidv4();
        await db.query(
          `INSERT INTO delivery_note_items (id, delivery_note_id, product_id, description, quantity) 
           VALUES (?, ?, ?, ?, ?)`,
          [itemId, deliveryNoteId, item.productId, item.description || null, item.quantity]
        );
      }
    }

    const created = await db.query('SELECT * FROM delivery_notes WHERE id = ?', [deliveryNoteId]);
    const createdItems = await db.query('SELECT * FROM delivery_note_items WHERE delivery_note_id = ?', [deliveryNoteId]);
    
    res.status(201).json({
      success: true,
      data: { ...created[0], items: createdItems }
    });
  } catch (error) {
    next(error);
  }
};

// Update delivery note
exports.updateDeliveryNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    console.log('📝 UPDATE Request body:', req.body);
    
    const { 
      invoiceId, deliveryDate, deliveryAddress, status, notes,
      recipientName, recipientPhone,
      driverName, driverPhone, vehicleNumber,
      deliveredAt, deliveredBy,
      // Also accept snake_case from API
      invoice_id, delivery_date, delivery_address,
      recipient_name, recipient_phone,
      driver_name, driver_phone, vehicle_number,
      delivered_at, delivered_by
    } = req.body;

    const existing = await db.query('SELECT * FROM delivery_notes WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Delivery note not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Convert ISO date to MySQL datetime format if provided
    let mysqlDeliveredAt = deliveredAt;
    if (deliveredAt && typeof deliveredAt === 'string') {
      try {
        const date = new Date(deliveredAt);
        mysqlDeliveredAt = date.toISOString().slice(0, 19).replace('T', ' ');
      } catch (e) {
        // If conversion fails, use as-is
      }
    }

    await db.query(
      `UPDATE delivery_notes 
       SET invoice_id = ?, delivery_date = ?, delivery_address = ?, 
           recipient_name = ?, recipient_phone = ?,
           driver_name = ?, driver_phone = ?, vehicle_number = ?,
           status = ?, notes = ?,
           delivered_at = ?, delivered_by = ?
       WHERE id = ?`,
      [
        (invoiceId || invoice_id) !== undefined ? (invoiceId || invoice_id) : existing[0].invoice_id,
        (deliveryDate || delivery_date) || existing[0].delivery_date,
        (deliveryAddress || delivery_address) !== undefined ? (deliveryAddress || delivery_address) : existing[0].delivery_address,
        (recipientName || recipient_name) !== undefined ? (recipientName || recipient_name) : existing[0].recipient_name,
        (recipientPhone || recipient_phone) !== undefined ? (recipientPhone || recipient_phone) : existing[0].recipient_phone,
        (driverName || driver_name) !== undefined ? (driverName || driver_name) : existing[0].driver_name,
        (driverPhone || driver_phone) !== undefined ? (driverPhone || driver_phone) : existing[0].driver_phone,
        (vehicleNumber || vehicle_number) !== undefined ? (vehicleNumber || vehicle_number) : existing[0].vehicle_number,
        status || existing[0].status,
        (notes) !== undefined ? (notes) : existing[0].notes,
        (mysqlDeliveredAt || delivered_at) !== undefined ? (mysqlDeliveredAt || delivered_at) : existing[0].delivered_at,
        (deliveredBy || delivered_by) !== undefined ? (deliveredBy || delivered_by) : existing[0].delivered_by,
        id
      ]
    );

    console.log('✅ Delivery note updated:', id, {
      driver_name: (driverName || driver_name) !== undefined ? (driverName || driver_name) : existing[0].driver_name,
      vehicle_number: (vehicleNumber || vehicle_number) !== undefined ? (vehicleNumber || vehicle_number) : existing[0].vehicle_number
    });

    const updated = await db.query('SELECT * FROM delivery_notes WHERE id = ?', [id]);
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete delivery note
exports.deleteDeliveryNote = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM delivery_notes WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Delivery note not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Delete items first
    await db.query('DELETE FROM delivery_note_items WHERE delivery_note_id = ?', [id]);
    await db.query('DELETE FROM delivery_notes WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'Delivery note deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
