const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/expense.controller');

router.get('/', authMiddleware, tenantIsolation, controller.listExpenses);
router.get('/:id', authMiddleware, tenantIsolation, controller.getExpenseById);

router.post('/', authMiddleware, tenantIsolation, [
  body('category').notEmpty().withMessage('Category is required'),
  body('amount').isFloat({ min: 0 }).withMessage('Amount must be a positive number'),
  body('date').isISO8601().withMessage('Valid date is required'),
  validate
], controller.createExpense);

router.put('/:id', authMiddleware, tenantIsolation, controller.updateExpense);
router.delete('/:id', authMiddleware, tenantIsolation, controller.deleteExpense);

module.exports = router;
