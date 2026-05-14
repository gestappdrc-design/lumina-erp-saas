const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/payment.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listPayments);
router.get('/:id', authMiddleware, tenantIsolation, controller.getPaymentById);

router.post('/', authMiddleware, tenantIsolation, [
  body('invoiceId').notEmpty().withMessage('Invoice ID is required'),
  body('amount').isFloat({ min: 0 }).withMessage('Amount must be positive'),
  body('method').notEmpty().withMessage('Payment method is required'),
  validate
], controller.createPayment);

router.put('/:id', authMiddleware, tenantIsolation, controller.updatePayment);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deletePayment);

module.exports = router;
