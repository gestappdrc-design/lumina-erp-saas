const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const authMiddleware = require('../middleware/auth').authMiddleware;
const controller = require('../controllers/auth.controller');

// ===========================================
// PASSWORD POLICY - Politique de mot de passe forte
// ===========================================
const strongPasswordValidator = body('password')
  .isLength({ min: 8 }).withMessage('Le mot de passe doit contenir au moins 8 caractères')
  .matches(/[A-Z]/).withMessage('Le mot de passe doit contenir au moins une majuscule')
  .matches(/[a-z]/).withMessage('Le mot de passe doit contenir au moins une minuscule')
  .matches(/[0-9]/).withMessage('Le mot de passe doit contenir au moins un chiffre')
  .matches(/[!@#$%^&*(),.?":{}|<>]/).withMessage('Le mot de passe doit contenir au moins un caractère spécial');

// Login
router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Email valide requis'),
  body('password').notEmpty().withMessage('Mot de passe requis'),
  validate
], controller.login);

// Register
router.post('/register', [
  body('email').isEmail().normalizeEmail().withMessage('Email valide requis'),
  strongPasswordValidator,
  body('name').trim().notEmpty().escape().withMessage('Nom requis'),
  validate
], controller.register);

// Get current user
router.get('/me', authMiddleware, controller.me);

// Change password
router.post('/change-password', [
  authMiddleware,
  body('currentPassword').notEmpty().withMessage('Mot de passe actuel requis'),
  body('newPassword')
    .isLength({ min: 8 }).withMessage('Le nouveau mot de passe doit contenir au moins 8 caractères')
    .matches(/[A-Z]/).withMessage('Le nouveau mot de passe doit contenir au moins une majuscule')
    .matches(/[a-z]/).withMessage('Le nouveau mot de passe doit contenir au moins une minuscule')
    .matches(/[0-9]/).withMessage('Le nouveau mot de passe doit contenir au moins un chiffre')
    .matches(/[!@#$%^&*(),.?":{}|<>]/).withMessage('Le nouveau mot de passe doit contenir au moins un caractère spécial'),
  validate
], controller.changePassword);

// Logout
router.post('/logout', authMiddleware, controller.logout);

// Forgot password — request reset code by email
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  validate
], controller.forgotPassword);

// Reset password using code received by email
router.post('/reset-password', [
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('code').isLength({ min: 6, max: 6 }).withMessage('6-digit code required'),
  body('newPassword')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[a-z]/).withMessage('Password must contain a lowercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a digit')
    .matches(/[!@#$%^&*(),.?":{}|<>]/).withMessage('Password must contain a special character'),
  validate
], controller.resetPassword);

module.exports = router;
