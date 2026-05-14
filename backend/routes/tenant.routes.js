const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const controller = require('../controllers/tenant.controller');

// Get current user's tenant info
router.get('/me', authMiddleware, controller.getMyTenant);

// System admin routes (no tenant isolation - only system admins without tenantId can access)
router.get('/', authMiddleware, controller.listTenants);
router.get('/:id', authMiddleware, controller.getTenantById);

router.post('/', authMiddleware, [
  body('name').notEmpty().withMessage('Name is required'),
  validate
], controller.createTenant);

router.put('/:id', authMiddleware, controller.updateTenant);
router.delete('/:id', authMiddleware, controller.deleteTenant);

module.exports = router;
