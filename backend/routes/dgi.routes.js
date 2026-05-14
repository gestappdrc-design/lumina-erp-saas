const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/dgi.controller');

// DGI configuration
router.get('/config', authMiddleware, tenantIsolation, controller.getDgiConfig);
router.put('/config', authMiddleware, tenantIsolation, [
  body('ifu').notEmpty().withMessage('IFU is required'),
  body('apiUrl').isURL().withMessage('Valid API URL is required'),
  validate
], controller.updateDgiConfig);

// Invoice normalization - Routes alignées avec le frontend
router.post('/invoices/:invoiceId/normalize', authMiddleware, tenantIsolation, controller.normalizeInvoice);
router.get('/invoices/:invoiceId/status', authMiddleware, tenantIsolation, controller.getNormalizedInvoiceStatus);
router.get('/normalized', authMiddleware, tenantIsolation, controller.listNormalizedInvoices);

// Cancel normalized invoice
router.post('/normalized/:id/cancel', authMiddleware, tenantIsolation, [
  body('reason').notEmpty().withMessage('Cancellation reason is required'),
  validate
], controller.cancelNormalizedInvoice);

module.exports = router;
