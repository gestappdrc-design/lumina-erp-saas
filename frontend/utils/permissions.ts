// Permission bit mappings
export const PERMISSION_BITS: Record<string, number> = {
  // Dashboard (0-7)
  'dashboard.view': 0,
  
  // Partners (1-7)
  'partners.view': 1,
  'partners.create': 2,
  'partners.edit': 3,
  'partners.delete': 4,
  
  // Invoices - Sales (8-15)
  'invoices.sales.view': 8,
  'invoices.sales.create': 9,
  'invoices.sales.edit': 10,
  'invoices.sales.delete': 11,
  'invoices.sales.approve': 12,
  
  // Invoices - Purchase (13-15)
  'invoices.purchase.view': 13,
  'invoices.purchase.create': 14,
  'invoices.purchase.edit': 15,
  
  // Delivery Notes (16-23)
  'delivery.view': 16,
  'delivery.create': 17,
  'delivery.edit': 18,
  'delivery.delete': 19,
  'delivery.approve': 20,
  
  // Payments (24-31)
  'payments.view': 24,
  'payments.create': 25,
  'payments.edit': 26,
  'payments.delete': 27,
  'payments.approve': 28,
  
  // Inventory - Products (32-39)
  'inventory.products.view': 32,
  'inventory.products.create': 33,
  'inventory.products.edit': 34,
  'inventory.products.delete': 35,
  
  // Inventory - Stock (36-39)
  'inventory.stock.view': 36,
  'inventory.stock.adjust': 37,
  
  // Expenses (40-47)
  'expenses.view': 40,
  'expenses.create': 41,
  'expenses.edit': 42,
  'expenses.delete': 43,
  'expenses.approve': 44,
  
  // API Keys (48-55)
  'apikeys.view': 48,
  'apikeys.create': 49,
  'apikeys.delete': 50,
  
  // Settings (56-63)
  'settings.company.view': 56,
  'settings.company.edit': 57,
  'settings.documents.view': 58,
  'settings.documents.edit': 59,
  'settings.workflow.view': 60,
  'settings.workflow.edit': 61,
  
  // Admin (64-71)
  'admin.users.view': 64,
  'admin.users.create': 65,
  'admin.users.edit': 66,
  'admin.users.delete': 67,
  'admin.tenants.view': 68,
  'admin.tenants.create': 69,
  'admin.tenants.edit': 70,
};

/**
 * Check if a bitfield permission value has a specific permission
 * @param permissionValue - The integer permission value from database
 * @param permission - The permission string to check (e.g., 'partners.view')
 * @returns true if the permission is granted
 */
export function hasPermissionBit(permissionValue: number, permission: string): boolean {
  const bitPosition = PERMISSION_BITS[permission];
  if (bitPosition === undefined) {
    console.warn(`Unknown permission: ${permission}`);
    return false;
  }
  return (permissionValue & (1 << bitPosition)) !== 0;
}

/**
 * Check if a bitfield permission value has ANY of the specified permissions
 * @param permissionValue - The integer permission value from database
 * @param permissions - Array of permission strings to check
 * @returns true if user has at least one of the permissions
 */
export function hasAnyPermissionBit(permissionValue: number, permissions: string[]): boolean {
  return permissions.some(permission => hasPermissionBit(permissionValue, permission));
}

/**
 * Get all permission strings from a bitfield value
 * @param permissionValue - The integer permission value from database
 * @returns Array of permission strings
 */
export function getPermissionsFromBitfield(permissionValue: number): string[] {
  const permissions: string[] = [];
  
  for (const [permission, bitPosition] of Object.entries(PERMISSION_BITS)) {
    if ((permissionValue & (1 << bitPosition)) !== 0) {
      permissions.push(permission);
    }
  }
  
  return permissions;
}
