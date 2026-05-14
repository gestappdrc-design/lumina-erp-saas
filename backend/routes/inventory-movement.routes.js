const express = require('express');
const router = express.Router();
const inventoryMovementController = require('../controllers/inventory-movement.controller');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');

// Apply authentication to all routes
router.use(authMiddleware);
router.use(tenantIsolation);

// Get all movements (with optional filters)
router.get('/', inventoryMovementController.listMovements);

// Get statistics for all products
router.get('/stats', inventoryMovementController.getAllProductsStats);

// Get statistics for specific product
router.get('/stats/:productId', inventoryMovementController.getProductStats);

// Create manual movement/adjustment
router.post('/', inventoryMovementController.createMovement);

module.exports = router;
