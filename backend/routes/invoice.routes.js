const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/invoice.controller');

// All routes require authentication and tenant isolation
router.get('/', authMiddleware, tenantIsolation, controller.listInvoices);
router.get('/:id', authMiddleware, tenantIsolation, controller.getInvoiceById);

router.post('/', authMiddleware, tenantIsolation, [
  body('reference').notEmpty().withMessage('Reference is required'),
  body('partnerId').notEmpty().withMessage('Partner ID is required'),
  body('date').isISO8601().withMessage('Valid date is required'),
  validate
], controller.createInvoice);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateInvoice);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteInvoice);

// ❌ Void (annulation) — for unpaid / non-DGI invoices
router.post('/:id/void', authMiddleware, tenantIsolation, [
  body('reason').isString().trim().isLength({ min: 3 }).withMessage('Reason is required (min 3 chars)'),
  validate
], controller.voidInvoice);

// 🧾 Credit note (avoir) — for paid / DGI-declared invoices
router.post('/:id/credit-note', authMiddleware, tenantIsolation, [
  body('reason').isString().trim().isLength({ min: 3 }).withMessage('Reason is required (min 3 chars)'),
  validate
], controller.createCreditNote);

// 🧾 Debit note (note de débit) — corrective re-invoicing
router.post('/:id/debit-note', authMiddleware, tenantIsolation, [
  body('reason').isString().trim().isLength({ min: 3 }).withMessage('Reason is required (min 3 chars)'),
  body('items').isArray({ min: 1 }).withMessage('At least one corrected item is required'),
  validate
], controller.createDebitNote);

// 🔗 Related documents (original + credit note + debit note)
router.get('/:id/related', authMiddleware, tenantIsolation, controller.getRelatedDocuments);

module.exports = router;
