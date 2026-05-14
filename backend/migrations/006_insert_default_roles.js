const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

// Default roles template
const DEFAULT_ROLES = [
  { 
    name: 'Admin',
    description: 'Full access to all modules',
    isSystemRole: true,
    permissions: [
      'dashboard.view', 'dashboard.view_statistics', 'dashboard.view_notifications',
      'partners.view', 'partners.create', 'partners.edit', 'partners.delete', 'partners.export', 'partners.import',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.delete', 'invoices.sales.approve', 'invoices.sales.cancel',
      'invoices.purchase.view', 'invoices.purchase.create', 'invoices.purchase.edit', 'invoices.purchase.delete', 'invoices.purchase.approve', 'invoices.purchase.cancel',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export', 'invoices.import',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.delete', 'delivery.download_pdf', 'delivery.print',
      'payments.view', 'payments.create', 'payments.edit', 'payments.delete', 'payments.validate', 'payments.export',
      'inventory.products.view', 'inventory.products.create', 'inventory.products.edit', 'inventory.products.delete',
      'inventory.stock.view', 'inventory.stock.adjust', 'inventory.stock.transfer', 'inventory.export', 'inventory.import',
      'expenses.view', 'expenses.create', 'expenses.edit', 'expenses.delete', 'expenses.approve', 'expenses.export',
      'apikeys.view', 'apikeys.create', 'apikeys.revoke', 'apikeys.manage_permissions',
      'settings.company.view', 'settings.company.edit', 'settings.documents.view', 'settings.documents.edit',
      'settings.workflow.view', 'settings.workflow.edit', 'settings.tax.view', 'settings.tax.edit',
      'admin.tenants.view', 'admin.tenants.create', 'admin.tenants.edit', 'admin.tenants.delete',
      'admin.users.view', 'admin.users.create', 'admin.users.edit', 'admin.users.delete', 'admin.users.reset_password',
      'admin.roles.view', 'admin.roles.create', 'admin.roles.edit', 'admin.roles.delete',
      'admin.licenses.view', 'admin.licenses.generate', 'admin.licenses.assign', 'admin.licenses.revoke'
    ]
  },
  { 
    name: 'Accountant',
    description: 'Financial operations focused',
    isSystemRole: true,
    permissions: [
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view', 'partners.create', 'partners.edit',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.approve',
      'invoices.purchase.view', 'invoices.purchase.create', 'invoices.purchase.edit',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export',
      'delivery.view', 'delivery.create', 'delivery.download_pdf',
      'payments.view', 'payments.create', 'payments.edit', 'payments.validate', 'payments.export',
      'expenses.view', 'expenses.create', 'expenses.edit', 'expenses.approve', 'expenses.export',
      'settings.company.view', 'settings.documents.view', 'settings.tax.view'
    ]
  },
  { 
    name: 'Sales Manager',
    description: 'Sales and customer focused',
    isSystemRole: true,
    permissions: [
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view', 'partners.create', 'partners.edit', 'partners.export',
      'invoices.sales.view', 'invoices.sales.create', 'invoices.sales.edit', 'invoices.sales.approve',
      'invoices.convert_to_invoice', 'invoices.download_pdf', 'invoices.print', 'invoices.export',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.download_pdf',
      'payments.view',
      'inventory.products.view', 'inventory.stock.view',
      'settings.company.view'
    ]
  },
  { 
    name: 'Warehouse Manager',
    description: 'Inventory and stock focused',
    isSystemRole: true,
    permissions: [
      'dashboard.view',
      'inventory.products.view', 'inventory.products.create', 'inventory.products.edit',
      'inventory.stock.view', 'inventory.stock.adjust', 'inventory.stock.transfer',
      'inventory.export', 'inventory.import',
      'delivery.view', 'delivery.create', 'delivery.edit', 'delivery.download_pdf', 'delivery.print',
      'invoices.purchase.view', 'invoices.purchase.create',
      'partners.view'
    ]
  },
  { 
    name: 'Viewer',
    description: 'Read-only access',
    isSystemRole: true,
    permissions: [
      'dashboard.view', 'dashboard.view_statistics',
      'partners.view',
      'invoices.sales.view', 'invoices.purchase.view', 'invoices.download_pdf',
      'delivery.view', 'delivery.download_pdf',
      'payments.view',
      'inventory.products.view', 'inventory.stock.view',
      'expenses.view',
      'settings.company.view', 'settings.documents.view'
    ]
  }
];

(async () => {
  try {
    console.log('🔄 Insertion des roles par défaut...\n');
    
    // Get all tenants
    const tenants = await db.query('SELECT id, name FROM tenants');
    console.log(`📊 Trouvé ${tenants.length} tenant(s)\n`);
    
    let totalRolesCreated = 0;
    let totalPermissionsCreated = 0;
    
    for (const tenant of tenants) {
      console.log(`\n🏢 Traitement du tenant: ${tenant.name} (${tenant.id})`);
      
      // Check if roles already exist for this tenant
      const existingRoles = await db.query(
        'SELECT COUNT(*) as count FROM roles WHERE tenant_id = ?',
        [tenant.id]
      );
      
      if (existingRoles[0].count > 0) {
        console.log(`   ⏭️  ${existingRoles[0].count} role(s) déjà existant(s), skip`);
        continue;
      }
      
      for (const roleTemplate of DEFAULT_ROLES) {
        const roleId = uuidv4();
        
        // Insert role
        await db.query(
          `INSERT INTO roles (id, tenant_id, name, description, is_system_role)
           VALUES (?, ?, ?, ?, ?)`,
          [roleId, tenant.id, roleTemplate.name, roleTemplate.description, roleTemplate.isSystemRole]
        );
        
        totalRolesCreated++;
        console.log(`   ✅ Role "${roleTemplate.name}" créé (${roleTemplate.permissions.length} permissions)`);
        
        // Insert permissions
        if (roleTemplate.permissions.length > 0) {
          const permissionValues = roleTemplate.permissions.map(perm => [roleId, perm]);
          const placeholders = permissionValues.map(() => '(?, ?)').join(', ');
          const flatValues = permissionValues.flat();
          
          await db.query(
            `INSERT INTO role_permissions (role_id, permission_key) VALUES ${placeholders}`,
            flatValues
          );
          
          totalPermissionsCreated += roleTemplate.permissions.length;
        }
      }
    }
    
    console.log(`\n✅ Migration terminée avec succès!`);
    console.log(`📊 Statistiques:`);
    console.log(`   - ${totalRolesCreated} roles créés`);
    console.log(`   - ${totalPermissionsCreated} permissions créées`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur lors de l\'insertion des roles:', error);
    console.error(error);
    process.exit(1);
  }
})();
