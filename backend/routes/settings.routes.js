const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/settings.controller');

// Company settings
router.get('/company', authMiddleware, tenantIsolation, controller.getCompanySettings);
router.put('/company', authMiddleware, tenantIsolation, [
  body('name').notEmpty().withMessage('Company name is required'),
  validate
], controller.updateCompanySettings);

// Document settings
router.get('/documents', authMiddleware, tenantIsolation, controller.getDocumentSettings);
router.put('/documents', authMiddleware, tenantIsolation, controller.updateDocumentSettings);

module.exports = router;
