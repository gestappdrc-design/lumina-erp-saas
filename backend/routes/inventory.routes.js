const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/inventory.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listInventory);
router.get('/:id', authMiddleware, tenantIsolation, controller.getInventoryById);

router.post('/', authMiddleware, tenantIsolation, [
  body('productId').notEmpty().withMessage('Product ID is required'),
  validate
], controller.createInventory);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateInventory);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteInventory);

// Inventory movements
router.post('/movements', authMiddleware, tenantIsolation, [
  body('inventoryId').notEmpty().withMessage('Inventory ID is required'),
  body('type').isIn(['IN', 'OUT']).withMessage('Type must be IN or OUT'),
  body('quantity').isFloat({ min: 0 }).withMessage('Quantity must be positive'),
  validate
], controller.addMovement);

module.exports = router;
