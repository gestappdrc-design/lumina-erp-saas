const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/product.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listProducts);
router.get('/:id', authMiddleware, tenantIsolation, controller.getProductById);

router.post('/', authMiddleware, tenantIsolation, [
  body('name').notEmpty().withMessage('Name is required'),
  body('unitPrice').optional().isFloat({ min: 0 }).withMessage('Unit price must be a positive number'),
  body('costPrice').optional().isFloat({ min: 0 }).withMessage('Cost price must be a positive number'),
  validate
], controller.createProduct);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateProduct);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteProduct);

module.exports = router;
