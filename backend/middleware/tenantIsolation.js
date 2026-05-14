// Middleware to ensure tenant isolation
const tenantIsolation = (req, res, next) => {
  // For admin users (no tenantId), allow access to all data
  if (!req.user || !req.user.tenantId) {
    return next();
  }

  // Inject tenantId into query parameters for automatic filtering
  req.tenantId = req.user.tenantId;
  
  // If creating/updating, ensure tenantId is set
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    if (req.body && typeof req.body === 'object') {
      req.body.tenantId = req.user.tenantId;
    }
  }

  next();
};

// Validate that resource belongs to user's tenant
const validateTenantAccess = (tenantIdField = 'tenant_id') => {
  return (req, res, next) => {
    // System admin bypass
    if (!req.user || !req.user.tenantId) {
      return next();
    }

    // The actual validation happens in controllers after fetching the resource
    // This middleware just marks that validation is required
    req.requireTenantValidation = true;
    req.tenantIdField = tenantIdField;

    next();
  };
};

module.exports = { tenantIsolation, validateTenantAccess };
