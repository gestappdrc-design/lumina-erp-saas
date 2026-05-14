const express = require('express');
const router = express.Router();
const licenseController = require('../controllers/license.controller');
const { authMiddleware } = require('../middleware/auth');

// Get current tenant's license
router.get('/tenant/current', authMiddleware, licenseController.getTenantLicense);

// List all licenses (with optional status filter)
router.get('/', authMiddleware, licenseController.listLicenses);

// Get single license
router.get('/:id', authMiddleware, licenseController.getLicense);

// Generate new licenses
router.post('/generate', authMiddleware, licenseController.generateLicenses);

// Assign license to tenant
router.post('/assign', authMiddleware, licenseController.assignLicense);

// Revoke license
router.put('/:id/revoke', authMiddleware, licenseController.revokeLicense);

// Delete license
router.delete('/:id', authMiddleware, licenseController.deleteLicense);

module.exports = router;
