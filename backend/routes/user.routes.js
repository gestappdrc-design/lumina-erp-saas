const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/user.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listUsers);
router.get('/:id', authMiddleware, tenantIsolation, controller.getUserById);

router.post('/', authMiddleware, tenantIsolation, [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('name').notEmpty().withMessage('Name is required'),
  validate
], controller.createUser);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateUser);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteUser);

module.exports = router;
