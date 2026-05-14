const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authMiddleware } = require('../middleware/auth');
const { tenantIsolation } = require('../middleware/tenantIsolation');
const controller = require('../controllers/workflow.controller');

// Workflow rules
router.get('/rules', authMiddleware, tenantIsolation, controller.listWorkflowRules);
router.get('/rules/:id', authMiddleware, tenantIsolation, controller.getWorkflowRuleById);

router.post('/rules', authMiddleware, tenantIsolation, [
  body('entityType').notEmpty().withMessage('Entity type is required'),
  body('approvers').isArray({ min: 1 }).withMessage('At least one approver is required'),
  validate
], controller.createWorkflowRule);

router.put('/rules/:id', authMiddleware, tenantIsolation, controller.updateWorkflowRule);
router.delete('/rules/:id', authMiddleware, tenantIsolation, controller.deleteWorkflowRule);

// Approval actions
router.post('/invoices/:invoiceId/approve', authMiddleware, tenantIsolation, [
  body('userId').notEmpty().withMessage('User ID is required'),
  validate
], controller.approveInvoice);

router.post('/invoices/:invoiceId/reject', authMiddleware, tenantIsolation, [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('comment').notEmpty().withMessage('Rejection comment is required'),
  validate
], controller.rejectInvoice);

// Approval history
router.get('/history/invoice/:invoiceId', authMiddleware, tenantIsolation, controller.getApprovalHistory);

// ============================================
// EXPENSE APPROVAL ROUTES
// ============================================

// Approve an expense
router.post('/expenses/:expenseId/approve', authMiddleware, tenantIsolation, [
  body('userId').notEmpty().withMessage('User ID is required'),
  validate
], controller.approveExpense);

// Reject an expense
router.post('/expenses/:expenseId/reject', authMiddleware, tenantIsolation, [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('comment').notEmpty().withMessage('Rejection comment is required'),
  validate
], controller.rejectExpense);

// Expense approval history
router.get('/history/expense/:expenseId', authMiddleware, tenantIsolation, controller.getExpenseApprovalHistory);

module.exports = router;
