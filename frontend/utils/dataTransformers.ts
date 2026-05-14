/**
 * Utility functions for transforming data between frontend (camelCase) and backend (snake_case)
 */

/**
 * Convert snake_case to camelCase
 */
export const snakeToCamel = (str: string): string => {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
};

/**
 * Convert camelCase to snake_case
 */
export const camelToSnake = (str: string): string => {
  return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
};

/**
 * Transform object keys from snake_case to camelCase
 */
export const transformKeysToCamel = <T = any>(obj: any): T => {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(transformKeysToCamel) as any;
  if (typeof obj !== 'object') return obj;

  const transformed: any = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const camelKey = snakeToCamel(key);
      transformed[camelKey] = transformKeysToCamel(obj[key]);
    }
  }
  return transformed;
};

/**
 * Transform object keys from camelCase to snake_case
 */
export const transformKeysToSnake = <T = any>(obj: any): T => {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(transformKeysToSnake) as any;
  if (typeof obj !== 'object') return obj;

  const transformed: any = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const snakeKey = camelToSnake(key);
      transformed[snakeKey] = transformKeysToSnake(obj[key]);
    }
  }
  return transformed;
};

/**
 * Map company settings from backend (snake_case) to frontend (camelCase)
 */
export const mapCompanySettingsFromDB = (dbSettings: any) => {
  if (!dbSettings) return null;
  
  return {
    tenantId: dbSettings.tenant_id,
    name: dbSettings.name || '',
    email: dbSettings.email || '',
    phone: dbSettings.phone || '',
    address: dbSettings.address || '',
    logoUrl: dbSettings.logo_url || '',
    rccm: dbSettings.rccm || '',
    idNat: dbSettings.id_nat || '',
    nif: dbSettings.nif || '',
    tvaNum: dbSettings.tva_num || '',
    capitalSocial: dbSettings.capital_social || '',
    bankReference: dbSettings.bank_reference || ''
  };
};

/**
 * Map company settings from frontend (camelCase) to backend (snake_case)
 */
export const mapCompanySettingsToDB = (settings: any) => {
  return {
    name: settings.name,
    email: settings.email,
    phone: settings.phone,
    address: settings.address,
    logoUrl: settings.logoUrl,
    rccm: settings.rccm,
    idNat: settings.idNat,
    nif: settings.nif,
    tvaNum: settings.tvaNum,
    capitalSocial: settings.capitalSocial,
    bankReference: settings.bankReference
  };
};

/**
 * Map document settings from backend (snake_case) to frontend (camelCase)
 */
export const mapDocumentSettingsFromDB = (dbSettings: any) => {
  if (!dbSettings) return null;
  
  return {
    tenantId: dbSettings.tenant_id,
    invoicePrefix: dbSettings.invoice_prefix || 'INV-',
    quotePrefix: dbSettings.quote_prefix || 'QT-',
    orderPrefix: dbSettings.order_prefix || 'PO-',
    deliveryNotePrefix: dbSettings.delivery_note_prefix || 'DN-',
    invoiceCounter: dbSettings.invoice_counter || 1,
    quoteCounter: dbSettings.quote_counter || 1,
    orderCounter: dbSettings.order_counter || 1,
    deliveryNoteCounter: dbSettings.delivery_note_counter || 1,
    primaryColor: dbSettings.primary_color || '#EA410C',
    showTaxColumn: dbSettings.show_tax_column !== false && dbSettings.show_tax_column !== 0,
    showDiscountColumn: dbSettings.show_discount_column !== false && dbSettings.show_discount_column !== 0,
    footerNotes: dbSettings.footer_notes || '',
    templateStyle: 'MODERN_ORANGE'
  };
};

/**
 * Map document settings from frontend (camelCase) to backend (snake_case)
 */
export const mapDocumentSettingsToDB = (settings: any) => {
  return {
    invoicePrefix: settings.invoicePrefix,
    quotePrefix: settings.quotePrefix,
    orderPrefix: settings.orderPrefix,
    deliveryNotePrefix: settings.deliveryNotePrefix,
    invoiceCounter: settings.invoiceCounter,
    quoteCounter: settings.quoteCounter,
    orderCounter: settings.orderCounter,
    deliveryNoteCounter: settings.deliveryNoteCounter,
    primaryColor: settings.primaryColor,
    showTaxColumn: settings.showTaxColumn,
    showDiscountColumn: settings.showDiscountColumn,
    footerNotes: settings.footerNotes
  };
};
