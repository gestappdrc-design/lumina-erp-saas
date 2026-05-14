const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/deliveryNote.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listDeliveryNotes);
router.get('/:id', authMiddleware, tenantIsolation, controller.getDeliveryNoteById);

router.post('/', authMiddleware, tenantIsolation, [
  body('partnerId').notEmpty().withMessage('Partner ID is required'),
  body('deliveryDate').isISO8601().withMessage('Valid delivery date is required'),
  validate
], controller.createDeliveryNote);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateDeliveryNote);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteDeliveryNote);

module.exports = router;
