const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/notifications.controller');

// List notifications (filtered by tenant and optionally by user)
router.get('/', authMiddleware, tenantIsolation, controller.listNotifications);

// Create notification
router.post('/', authMiddleware, tenantIsolation, controller.createNotification);

// Mark as read
router.put('/:id/read', authMiddleware, tenantIsolation, controller.markAsRead);

// Delete notification
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteNotification);

module.exports = router;
