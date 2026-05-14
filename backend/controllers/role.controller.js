const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

/**
 * @route   GET /api/v1/roles?tenantId=xxx
 * @desc    Get all roles for a tenant (ROOT_ADMIN can pass tenantId in query)
 * @access  Private
 */
exports.listRoles = async (req, res) => {
  try {
    // ROOT_ADMIN can specify tenantId in query, otherwise use JWT tenantId
    const tenantId = req.query.tenantId || req.tenantId;
    
    if (!tenantId) {
      return res.status(400).json({ 
        error: 'Tenant ID required',
        message: 'Please provide tenantId in query parameter or ensure your token contains a tenantId'
      });
    }
    
    // Get roles for this tenant
    const roles = await db.query(
      'SELECT * FROM roles WHERE tenant_id = ? ORDER BY name',
      [tenantId]
    );
    
    // Get permissions for each role
    for (const role of roles) {
      const permissions = await db.query(
        'SELECT permission_key FROM role_permissions WHERE role_id = ?',
        [role.id]
      );
      role.permissions = permissions.map(p => p.permission_key);
    }
    
    res.json(roles);
  } catch (error) {
    console.error('❌ Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles', details: error.message });
  }
};

/**
 * @route   GET /api/v1/roles/:id
 * @desc    Get a single role with its permissions
 * @access  Private
 */
exports.getRole = async (req, res) => {
  try {
    const { id } = req.params;
    
    const [role] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    // Verify access: either user belongs to same tenant or is ROOT_ADMIN
    if (req.tenantId && req.tenantId !== role.tenant_id) {
      return res.status(403).json({ error: 'Access denied: role belongs to different tenant' });
    }
    
    // Get permissions
    const permissions = await db.query(
      'SELECT permission_key FROM role_permissions WHERE role_id = ?',
      [id]
    );
    role.permissions = permissions.map(p => p.permission_key);
    
    res.json(role);
  } catch (error) {
    console.error('❌ Error fetching role:', error);
    res.status(500).json({ error: 'Failed to fetch role', details: error.message });
  }
};

/**
 * @route   POST /api/v1/roles
 * @desc    Create a new role
 * @access  Private
 */
exports.createRole = async (req, res) => {
  try {
    const { name, description, permissions = [], tenant_id } = req.body;
    // ROOT_ADMIN can specify tenant_id in body, otherwise use JWT tenantId
    const tenantId = tenant_id || req.tenantId;
    
    if (!name) {
      return res.status(400).json({ error: 'Role name is required' });
    }
    
    if (!tenantId) {
      return res.status(400).json({ 
        error: 'Tenant ID required',
        message: 'Please provide tenant_id in request body or ensure your token contains a tenantId'
      });
    }
    
    // Verify tenant exists
    const [tenant] = await db.query(
      'SELECT id FROM tenants WHERE id = ?',
      [tenantId]
    );
    
    if (!tenant) {
      return res.status(404).json({ 
        error: 'Tenant not found',
        message: `Le tenant avec l'ID ${tenantId} n'existe pas. Veuillez créer un tenant d'abord.`
      });
    }
    
    // Check if role name already exists for this tenant
    const [existing] = await db.query(
      'SELECT id FROM roles WHERE tenant_id = ? AND name = ?',
      [tenantId, name]
    );
    
    if (existing) {
      return res.status(409).json({ error: 'Role name already exists for this tenant' });
    }
    
    const roleId = uuidv4();
    
    // Create role
    await db.query(
      `INSERT INTO roles (id, tenant_id, name, description, is_system_role) 
       VALUES (?, ?, ?, ?, false)`,
      [roleId, tenantId, name, description || null]
    );
    
    // Add permissions
    if (permissions.length > 0) {
      const permissionValues = permissions.map(perm => [roleId, perm]);
      const placeholders = permissionValues.map(() => '(?, ?)').join(', ');
      const flatValues = permissionValues.flat();
      
      await db.query(
        `INSERT INTO role_permissions (role_id, permission_key) VALUES ${placeholders}`,
        flatValues
      );
    }
    
    // Fetch created role
    const [createdRole] = await db.query('SELECT * FROM roles WHERE id = ?', [roleId]);
    createdRole.permissions = permissions;
    
    res.status(201).json(createdRole);
  } catch (error) {
    console.error('❌ Error creating role:', error);
    res.status(500).json({ error: 'Failed to create role', details: error.message });
  }
};

/**
 * @route   PUT /api/v1/roles/:id
 * @desc    Update a role
 * @access  Private
 */
exports.updateRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, permissions } = req.body;
    
    // Get the role first to find its tenant_id
    const [role] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    // Verify access: either user belongs to same tenant or is ROOT_ADMIN
    if (req.tenantId && req.tenantId !== role.tenant_id) {
      return res.status(403).json({ error: 'Access denied: role belongs to different tenant' });
    }
    
    // Prevent editing system roles
    if (role.is_system_role) {
      return res.status(403).json({ error: 'System roles cannot be modified' });
    }
    
    // Update role
    await db.query(
      'UPDATE roles SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [name || role.name, description !== undefined ? description : role.description, id]
    );
    
    // Update permissions if provided
    if (permissions) {
      // Delete existing permissions
      await db.query('DELETE FROM role_permissions WHERE role_id = ?', [id]);
      
      // Add new permissions
      if (permissions.length > 0) {
        const permissionValues = permissions.map(perm => [id, perm]);
        const placeholders = permissionValues.map(() => '(?, ?)').join(', ');
        const flatValues = permissionValues.flat();
        
        await db.query(
          `INSERT INTO role_permissions (role_id, permission_key) VALUES ${placeholders}`,
          flatValues
        );
      }
    }
    
    // Fetch updated role
    const [updatedRole] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    const perms = await db.query('SELECT permission_key FROM role_permissions WHERE role_id = ?', [id]);
    updatedRole.permissions = perms.map(p => p.permission_key);
    
    res.json(updatedRole);
  } catch (error) {
    console.error('❌ Error updating role:', error);
    res.status(500).json({ error: 'Failed to update role', details: error.message });
  }
};

/**
 * @route   DELETE /api/v1/roles/:id
 * @desc    Delete a role
 * @access  Private
 */
exports.deleteRole = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get the role first to find its tenant_id
    const [role] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    // Verify access: either user belongs to same tenant or is ROOT_ADMIN
    if (req.tenantId && req.tenantId !== role.tenant_id) {
      return res.status(403).json({ error: 'Access denied: role belongs to different tenant' });
    }
    
    // Prevent deleting system roles
    if (role.is_system_role) {
      return res.status(403).json({ error: 'System roles cannot be deleted' });
    }
    
    // Check if role is assigned to any users (using role_id column)
    const users = await db.query('SELECT COUNT(*) as count FROM users WHERE role_id = ?', [id]);
    
    if (users[0].count > 0) {
      return res.status(409).json({ error: `Cannot delete role: ${users[0].count} user(s) are assigned to this role` });
    }
    
    // Delete role (permissions will be deleted automatically via CASCADE)
    await db.query('DELETE FROM roles WHERE id = ?', [id]);
    
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting role:', error);
    res.status(500).json({ error: 'Failed to delete role', details: error.message });
  }
};

/**
 * @route   GET /api/v1/roles/:id/permissions
 * @desc    Get permissions for a role
 * @access  Private
 */
exports.getRolePermissions = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get the role first
    const [role] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    // Verify access: either user belongs to same tenant or is ROOT_ADMIN
    if (req.tenantId && req.tenantId !== role.tenant_id) {
      return res.status(403).json({ error: 'Access denied: role belongs to different tenant' });
    }
    
    const permissions = await db.query(
      'SELECT permission_key FROM role_permissions WHERE role_id = ?',
      [id]
    );
    
    res.json(permissions.map(p => p.permission_key));
  } catch (error) {
    console.error('❌ Error fetching role permissions:', error);
    res.status(500).json({ error: 'Failed to fetch role permissions', details: error.message });
  }
};

/**
 * @route   PUT /api/v1/roles/:id/permissions
 * @desc    Update permissions for a role
 * @access  Private
 */
exports.updateRolePermissions = async (req, res) => {
  try {
    const { id } = req.params;
    const { permissions = [] } = req.body;
    
    // Get the role first
    const [role] = await db.query('SELECT * FROM roles WHERE id = ?', [id]);
    
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    
    // Verify access: either user belongs to same tenant or is ROOT_ADMIN
    if (req.tenantId && req.tenantId !== role.tenant_id) {
      return res.status(403).json({ error: 'Access denied: role belongs to different tenant' });
    }
    
    // Prevent modifying system roles
    if (role.is_system_role) {
      return res.status(403).json({ error: 'System role permissions cannot be modified' });
    }
    
    // Delete existing permissions
    await db.query('DELETE FROM role_permissions WHERE role_id = ?', [id]);
    
    // Add new permissions
    if (permissions.length > 0) {
      const permissionValues = permissions.map(perm => [id, perm]);
      const placeholders = permissionValues.map(() => '(?, ?)').join(', ');
      const flatValues = permissionValues.flat();
      
      await db.query(
        `INSERT INTO role_permissions (role_id, permission_key) VALUES ${placeholders}`,
        flatValues
      );
    }
    
    res.json({ message: 'Permissions updated successfully', permissions });
  } catch (error) {
    console.error('❌ Error updating role permissions:', error);
    res.status(500).json({ error: 'Failed to update role permissions', details: error.message });
  }
};
