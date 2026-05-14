const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

// List users
exports.listUsers = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || req.query.tenantId;
    const role = req.query.role;
    
    let sql = `
      SELECT 
        u.id, 
        u.tenant_id, 
        u.email, 
        u.name, 
        u.role, 
        u.role_id,
        r.name as role_name,
        u.permissions, 
        u.is_active, 
        u.last_login_at, 
        u.created_at 
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE 1=1
    `;
    const params = [];

    if (tenantId) {
      sql += ' AND u.tenant_id = ?';
      params.push(tenantId);
    }

    if (role) {
      sql += ' AND u.role = ?';
      params.push(role);
    }

    sql += ' ORDER BY u.name ASC';

    const users = await db.query(sql, params);
    
    res.json({
      success: true,
      data: users
    });
  } catch (error) {
    next(error);
  }
};

// Get user by ID
exports.getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const users = await db.query(
      'SELECT id, tenant_id, email, name, role, permissions, is_active, last_login_at, created_at FROM users WHERE id = ? LIMIT 1',
      [id]
    );

    if (!users || users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const user = users[0];

    if (req.tenantId && user.tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// Create user
exports.createUser = async (req, res, next) => {
  try {
    // Support both camelCase and snake_case
    const tenantId = req.body.tenantId || req.body.tenant_id;
    const roleId = req.body.roleId || req.body.role_id;
    const isActive = req.body.isActive !== undefined ? req.body.isActive : req.body.is_active;
    const { email, password, name, permissions } = req.body;

    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        message: 'Email, password and name are required'
      });
    }

    // Check if email already exists
    const existingUsers = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existingUsers && existingUsers.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Email already exists'
      });
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);
    
    // Final tenant ID (from body or from JWT)
    const finalTenantId = tenantId || req.tenantId;
    
    // Final is_active value (convert boolean to 1/0)
    const finalIsActive = isActive !== undefined ? (isActive ? 1 : 0) : 1;
    
    // Final permissions (null if undefined)
    const finalPermissions = permissions !== undefined ? permissions : null;
    
    // Insert user - explicitly set role to NULL to avoid default ENUM value
    await db.query(
      `INSERT INTO users (id, tenant_id, email, password_hash, name, role, role_id, permissions, is_active, require_password_change) 
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, TRUE)`,
      [
        id, 
        finalTenantId, 
        email, 
        passwordHash, 
        name, 
        roleId || null,
        finalPermissions, 
        finalIsActive
      ]
    );

    const created = await db.query(
      'SELECT id, tenant_id, email, name, role_id, permissions, is_active, require_password_change, created_at FROM users WHERE id = ?',
      [id]
    );
    
    res.status(201).json({
      success: true,
      data: created[0]
    });
  } catch (error) {
    next(error);
  }
};

// Update user
exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    // Support both camelCase and snake_case
    const isActive = req.body.isActive !== undefined ? req.body.isActive : req.body.is_active;
    const roleId = req.body.roleId || req.body.role_id;
    const { email, password, name, permissions } = req.body;
    
    console.log(`🔧 [updateUser] Updating user ${id}`);
    console.log(`📝 [updateUser] roleId received:`, roleId);
    console.log(`📦 [updateUser] Full body:`, req.body);

    const existing = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // If email is changing, check it's not already taken
    if (email && email !== existing[0].email) {
      const emailCheck = await db.query('SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1', [email, id]);
      if (emailCheck && emailCheck.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }
    }

    let passwordHash = existing[0].password_hash;
    let requirePasswordChange = existing[0].require_password_change;
    
    if (password) {
      // When password is being reset, hash it and require user to change it on next login
      passwordHash = await bcrypt.hash(password, 10);
      requirePasswordChange = 1; // Force password change on next login
      console.log(`🔑 [updateUser] Password reset for user ${id} - requiring password change`);
    }

    // Final is_active value (convert boolean to 1/0)
    const finalIsActive = isActive !== undefined ? (isActive ? 1 : 0) : existing[0].is_active;
    
    // Final permissions (null if undefined)
    const finalPermissions = permissions !== undefined ? permissions : existing[0].permissions;

    await db.query(
      `UPDATE users 
       SET email = ?, password_hash = ?, name = ?, role_id = ?, permissions = ?, is_active = ?, require_password_change = ?
       WHERE id = ?`,
      [
        email || existing[0].email,
        passwordHash,
        name || existing[0].name,
        roleId || existing[0].role_id,
        finalPermissions,
        finalIsActive,
        requirePasswordChange,
        id
      ]
    );

    const updated = await db.query(
      'SELECT id, tenant_id, email, name, role, role_id, permissions, is_active, last_login_at, created_at FROM users WHERE id = ?',
      [id]
    );
    
    res.json({
      success: true,
      data: updated[0]
    });
  } catch (error) {
    next(error);
  }
};

// Delete user
exports.deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    
    if (!existing || existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (req.tenantId && existing[0].tenant_id !== req.tenantId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    await db.query('DELETE FROM users WHERE id = ?', [id]);
    
    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};
