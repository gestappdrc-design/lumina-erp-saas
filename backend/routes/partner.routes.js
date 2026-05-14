const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/partner.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listPartners);
router.get('/:id', authMiddleware, tenantIsolation, controller.getPartnerById);

router.post('/', authMiddleware, tenantIsolation, [
  body('name').notEmpty().withMessage('Name is required'),
  body('type').isIn(['CLIENT', 'SUPPLIER']).withMessage('Type must be CLIENT or SUPPLIER'),
  validate
], controller.createPartner);

router.put('/:id', authMiddleware, tenantIsolation, controller.updatePartner);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deletePartner);

module.exports = router;
