const express = require('express');
const router = express.Router();
const controller = require('../controllers/role.controller');
const { authMiddleware } = require('../middleware/auth');

// All routes require authentication
router.use(authMiddleware);

// Role CRUD routes
router.get('/', controller.listRoles);              // GET /api/v1/roles
router.get('/:id', controller.getRole);             // GET /api/v1/roles/:id
router.post('/', controller.createRole);            // POST /api/v1/roles
router.put('/:id', controller.updateRole);          // PUT /api/v1/roles/:id
router.delete('/:id', controller.deleteRole);       // DELETE /api/v1/roles/:id

// Permission routes
router.get('/:id/permissions', controller.getRolePermissions);        // GET /api/v1/roles/:id/permissions
router.put('/:id/permissions', controller.updateRolePermissions);     // PUT /api/v1/roles/:id/permissions

module.exports = router;
