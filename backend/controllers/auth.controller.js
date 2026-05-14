const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      tenantId: user.tenant_id,
      role: user.role,
      permissions: user.permissions
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '8h' } // 8 heures au lieu de 30 jours
  );
};

// Login
exports.login = async (req, res, next) => {
  try {
    const { email, password, tenantName, username } = req.body;
    
    console.log(`🔐 [LOGIN] Tentative de connexion: ${email}`);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Find user by email with tenant information and role
    const users = await db.query(
      `SELECT u.*, t.name as tenant_name, t.slug as tenant_slug, r.name as role_name
       FROM users u 
       LEFT JOIN tenants t ON u.tenant_id = t.id 
       LEFT JOIN roles r ON u.role_id = r.id
       WHERE u.email = ? AND u.is_active = TRUE 
       LIMIT 1`,
      [email]
    );
    
    console.log(`📊 [LOGIN] Utilisateurs trouvés: ${users?.length || 0}`);

    if (!users || users.length === 0) {
      console.log(`❌ [LOGIN] Utilisateur non trouvé ou inactif: ${email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    const user = users[0];
    
    console.log(`👤 [LOGIN] User: ${user.email}, Active: ${user.is_active}, Role: ${user.role}, RoleName: ${user.role_name}, RoleId: ${user.role_id}`);

    // Set permissions based on role (support both legacy and new RBAC system)
    if (user.role === 'ADMIN' || user.role_name === 'Admin') {
      user.permissions = ['*'];
      console.log(`✅ [LOGIN] ADMIN - All permissions granted`);
    } else if (user.role_id) {
      // New RBAC system: load permissions from role_permissions table
      const rolePerms = await db.query(
        'SELECT permission_key FROM role_permissions WHERE role_id = ?',
        [user.role_id]
      );
      user.permissions = rolePerms.map(p => p.permission_key);
      console.log(`✅ [LOGIN] RBAC permissions loaded: ${user.permissions.length} permissions`);
    } else {
      user.permissions = [];
      console.log(`⚠️ [LOGIN] No role assigned - empty permissions`);
    }

    // Check password
    console.log(`🔑 [LOGIN] Vérification mot de passe...`);
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    
    console.log(`🔑 [LOGIN] Mot de passe valide: ${isPasswordValid}`);

    if (!isPasswordValid) {
      console.log(`❌ [LOGIN] Mot de passe invalide pour: ${email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Additional validation if tenantName is provided (for tenant users)
    if (tenantName && user.tenant_id) {
      // Normalize for comparison (case-insensitive)
      const normalizedInput = tenantName.toLowerCase().trim();
      const normalizedTenantName = (user.tenant_name || '').toLowerCase().trim();
      const normalizedTenantSlug = (user.tenant_slug || '').toLowerCase().trim();
      
      console.log(`🏢 [LOGIN] Tenant check: input="${normalizedInput}" vs name="${normalizedTenantName}" / slug="${normalizedTenantSlug}"`);
      
      // Check if tenantName matches either tenant name or slug
      if (normalizedInput !== normalizedTenantName && normalizedInput !== normalizedTenantSlug) {
        console.log(`❌ [LOGIN] Tenant mismatch for: ${email}`);
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
    }

    // Additional validation if username is provided
    if (username && user.name) {
      // Normalize for comparison (case-insensitive)
      const normalizedInput = username.toLowerCase().trim();
      const normalizedUserName = user.name.toLowerCase().trim();
      
      console.log(`👤 [LOGIN] Username check: input="${normalizedInput}" vs db="${normalizedUserName}"`);
      
      if (normalizedInput !== normalizedUserName) {
        console.log(`❌ [LOGIN] Username mismatch for: ${email}`);
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials'
        });
      }
    }

    // Update last login
    await db.query(
      'UPDATE users SET last_login_at = NOW() WHERE id = ?',
      [user.id]
    );

    // Generate token
    const token = generateToken(user);

    // Get tenant information
    let tenant = null;
    if (user.tenant_id) {
      const tenants = await db.query(
        'SELECT id, name, slug, subscription_expires_at, is_active FROM tenants WHERE id = ? LIMIT 1',
        [user.tenant_id]
      );
      tenant = tenants && tenants.length > 0 ? tenants[0] : null;

      // 🔒 License / subscription enforcement (tenant users only — ROOT_ADMIN bypass)
      if (tenant) {
        if (tenant.is_active === 0 || tenant.is_active === false) {
          return res.status(403).json({
            success: false,
            code: 'TENANT_INACTIVE',
            message: 'Votre entreprise est désactivée. Contactez l\'administrateur.'
          });
        }

        if (tenant.subscription_expires_at) {
          const expiresAt = new Date(tenant.subscription_expires_at);
          if (!isNaN(expiresAt.getTime()) && expiresAt < new Date()) {
            // Mark assigned licenses of this tenant as EXPIRED (best-effort)
            try {
              await db.query(
                "UPDATE licenses SET status = 'EXPIRED' WHERE tenant_id = ? AND status = 'ASSIGNED' AND expires_at < NOW()",
                [tenant.id]
              );
            } catch (e) {
              console.warn('[auth] Failed to mark expired licenses:', e.message);
            }

            return res.status(403).json({
              success: false,
              code: 'LICENSE_EXPIRED',
              message: `La licence de votre entreprise a expiré le ${expiresAt.toLocaleDateString('fr-FR')}. Veuillez contacter l'administrateur pour la renouveler.`,
              expiresAt: tenant.subscription_expires_at
            });
          }
        }
      }
    }

    // Remove password from response
    delete user.password_hash;

    res.json({
      success: true,
      data: {
        token,
        user: {
          ...user,
          requirePasswordChange: user.require_password_change === 1 || user.require_password_change === true
        },
        tenant: tenant || { id: user.tenant_id, name: user.tenant_name }
      }
    });
  } catch (error) {
    next(error);
  }
};

// Register (create new user)
exports.register = async (req, res, next) => {
  try {
    const { email, password, name, role, tenantId } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email, password, and name'
      });
    }

    // Check if user already exists
    const existing = await db.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (existing && existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user
    const userId = uuidv4();
    await db.query(
      `INSERT INTO users (id, tenant_id, email, password_hash, name, role, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, TRUE)`,
      [userId, tenantId || null, email, passwordHash, name, role || 'VIEWER']
    );

    // Fetch created user
    const users = await db.query('SELECT * FROM users WHERE id = ?', [userId]);
    const user = users[0];

    // Generate token
    const token = generateToken(user);

    // Remove password from response
    delete user.password_hash;

    res.status(201).json({
      success: true,
      data: {
        token,
        user
      }
    });
  } catch (error) {
    next(error);
  }
};

// Get current user
exports.me = async (req, res, next) => {
  try {
    const users = await db.query(
      `SELECT u.*, r.name as role_name
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.id
       WHERE u.id = ? LIMIT 1`,
      [req.user.id]
    );

    if (!users || users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const user = users[0];
    
    // Set permissions based on role (support both legacy and new RBAC system)
    if (user.role === 'ADMIN' || user.role_name === 'Admin') {
      user.permissions = ['*'];
    } else if (user.role_id) {
      // New RBAC system: load permissions from role_permissions table
      const rolePerms = await db.query(
        'SELECT permission_key FROM role_permissions WHERE role_id = ?',
        [user.role_id]
      );
      user.permissions = rolePerms.map(p => p.permission_key);
    } else {
      user.permissions = [];
    }
    
    delete user.password_hash;

    res.json({
      success: true,
      data: {
        user: user
      }
    });
  } catch (error) {
    next(error);
  }
};

// Change password
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Please provide current and new password'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters'
      });
    }

    // Get user with password hash
    const users = await db.query(
      'SELECT id, password_hash FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (!users || users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const user = users[0];

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    // Update password and set require_password_change to FALSE
    await db.query(
      'UPDATE users SET password_hash = ?, require_password_change = FALSE WHERE id = ?',
      [newPasswordHash, userId]
    );

    console.log(`✅ Password changed for user ${userId}`);

    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Logout (client-side token removal, but we can log it)
exports.logout = async (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
};

// ===========================================
// PASSWORD RESET FLOW (forgot password)
// ===========================================
const { sendMail } = require('../utils/mailer');

const RESET_CODE_TTL_MINUTES = 15;
const RESET_CODE_MAX_ATTEMPTS = 5;

function generateResetCode() {
  // 6-digit numeric code
  return String(Math.floor(100000 + Math.random() * 900000));
}

// POST /auth/forgot-password { email }
// Always responds 200 (no user enumeration)
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const genericResponse = {
      success: true,
      message: 'If an account exists for this email, a reset code has been sent.'
    };

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const users = await db.query(
      'SELECT id, email, name FROM users WHERE email = ? AND is_active = TRUE LIMIT 1',
      [email]
    );

    if (!users || users.length === 0) {
      console.log(`🔐 [FORGOT] No active user for ${email} — returning generic response`);
      return res.json(genericResponse);
    }

    const user = users[0];

    // Invalidate any previous unused codes
    await db.query(
      'UPDATE password_reset_codes SET used = 1 WHERE user_id = ? AND used = 0',
      [user.id]
    );

    const code = generateResetCode();
    const codeHash = await bcrypt.hash(code, 10);
    const id = uuidv4();
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60 * 1000);

    await db.query(
      `INSERT INTO password_reset_codes (id, user_id, email, code_hash, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, user.id, user.email, codeHash, expiresAt]
    );

    // Send email
    const subject = 'Lumina ERP — Password reset code';
    const text =
      `Hello ${user.name || ''},\n\n` +
      `We received a request to reset your Lumina ERP password.\n\n` +
      `Your verification code is: ${code}\n\n` +
      `This code expires in ${RESET_CODE_TTL_MINUTES} minutes.\n` +
      `If you did not request this, please ignore this email.\n\n` +
      `— Lumina ERP`;

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
        <h2 style="color:#4f46e5;margin:0 0 12px">Password reset</h2>
        <p>Hello ${user.name ? user.name : ''},</p>
        <p>We received a request to reset your <strong>Lumina ERP</strong> password.</p>
        <p>Your verification code is:</p>
        <div style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f3f4f6;padding:16px;text-align:center;border-radius:8px;margin:16px 0">
          ${code}
        </div>
        <p style="color:#6b7280;font-size:13px">This code expires in ${RESET_CODE_TTL_MINUTES} minutes.</p>
        <p style="color:#6b7280;font-size:13px">If you did not request this, please ignore this email.</p>
      </div>
    `;

    try {
      await sendMail({ to: user.email, subject, text, html });
      console.log(`📧 [FORGOT] Reset code sent to ${user.email}`);
    } catch (mailErr) {
      console.error('❌ [FORGOT] Failed to send email:', mailErr.message);
      // Do NOT leak info; still return generic response
    }

    res.json(genericResponse);
  } catch (error) {
    next(error);
  }
};

// POST /auth/reset-password { email, code, newPassword }
exports.resetPassword = async (req, res, next) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, code and new password are required'
      });
    }

    const rows = await db.query(
      `SELECT * FROM password_reset_codes
       WHERE email = ? AND used = 0
       ORDER BY created_at DESC LIMIT 1`,
      [email]
    );

    if (!rows || rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired code'
      });
    }

    const record = rows[0];

    // Check expiration
    if (new Date(record.expires_at) < new Date()) {
      await db.query('UPDATE password_reset_codes SET used = 1 WHERE id = ?', [record.id]);
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired code'
      });
    }

    // Check attempts
    if (record.attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await db.query('UPDATE password_reset_codes SET used = 1 WHERE id = ?', [record.id]);
      return res.status(400).json({
        success: false,
        message: 'Too many attempts. Please request a new code.'
      });
    }

    // Verify code
    const isValid = await bcrypt.compare(String(code), record.code_hash);
    if (!isValid) {
      await db.query(
        'UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ?',
        [record.id]
      );
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired code'
      });
    }

    // Mark used
    await db.query('UPDATE password_reset_codes SET used = 1 WHERE id = ?', [record.id]);

    // Update user password
    const newHash = await bcrypt.hash(newPassword, 10);
    await db.query(
      'UPDATE users SET password_hash = ?, require_password_change = 0 WHERE id = ?',
      [newHash, record.user_id]
    );

    console.log(`✅ [RESET] Password reset successful for ${email}`);

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in.'
    });
  } catch (error) {
    next(error);
  }
};
