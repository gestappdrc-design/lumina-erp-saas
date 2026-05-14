const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/apicredentials.controller');

// All routes require authentication and tenant isolation
router.get('/', authMiddleware, tenantIsolation, controller.listCredentials);
router.get('/:id', authMiddleware, tenantIsolation, controller.getCredentialById);
router.post('/', authMiddleware, tenantIsolation, controller.createCredential);
router.put('/:id', authMiddleware, tenantIsolation, controller.updateCredential);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteCredential);
router.post('/:id/test', authMiddleware, tenantIsolation, controller.testCredential);

module.exports = router;
