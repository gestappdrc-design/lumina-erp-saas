/**
 * Error Handler Middleware
 * - En développement: affiche les détails complets
 * - En production: messages génériques (sécurité)
 */
module.exports = (err, req, res, next) => {
  // Log l'erreur en interne (pour monitoring)
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ❌ Error:`, {
    message: err.message,
    path: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?.id || 'anonymous',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });

  const statusCode = err.statusCode || 500;
  
  // Messages d'erreur sécurisés en production
  let message = err.message || 'Une erreur est survenue';
  
  // En production, masquer les détails sensibles
  if (process.env.NODE_ENV === 'production') {
    // Ne pas exposer les erreurs de base de données
    if (err.code === 'ER_DUP_ENTRY') {
      message = 'Cette ressource existe déjà';
    } else if (err.code?.startsWith('ER_')) {
      message = 'Erreur de traitement des données';
    } else if (statusCode === 500) {
      message = 'Erreur interne du serveur';
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    // Stack trace uniquement en développement
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      code: err.code 
    })
  });
};
