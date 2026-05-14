const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const errorHandler = require('./middleware/errorHandler');
const db = require('./config/database');

// Import Routes
const authRoutes = require('./routes/auth.routes');
const tenantRoutes = require('./routes/tenant.routes');
const userRoutes = require('./routes/user.routes');
const invoiceRoutes = require('./routes/invoice.routes');
const partnerRoutes = require('./routes/partner.routes');
const productRoutes = require('./routes/product.routes');
const expenseRoutes = require('./routes/expense.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const paymentRoutes = require('./routes/payment.routes');
const deliveryNoteRoutes = require('./routes/deliveryNote.routes');
const workflowRoutes = require('./routes/workflow.routes');
const dgiRoutes = require('./routes/dgi.routes');
const settingsRoutes = require('./routes/settings.routes');
const notificationRoutes = require('./routes/notifications.routes');
const apiCredentialsRoutes = require('./routes/apicredentials.routes');
const inventoryMovementRoutes = require('./routes/inventory-movement.routes');

const app = express();

// Trust proxy - Required when behind Nginx reverse proxy
// Allows express-rate-limit and req.ip to work correctly
app.set('trust proxy', 1);

// ===========================================
// SECURITY MIDDLEWARE
// ===========================================

// Helmet - Security headers (XSS, clickjacking, etc.)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS - Configure allowed origins from environment
const allowedOrigins = process.env.CORS_ORIGIN 
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim().replace(/\/$/, ''))
  : ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:5001'];

const isProduction = process.env.NODE_ENV === 'production';

app.use(cors({
  origin: (origin, callback) => {
    // Pas d'origin = requêtes serveur-à-serveur (curl, postman, mobile apps, health checks)
    if (!origin) {
      return callback(null, true);
    }

    // Nettoyer l'origin (enlever trailing slash)
    const cleanOrigin = origin.replace(/\/$/, '');

    // En développement, autoriser toutes les origines locales
    if (!isProduction) {
      if (cleanOrigin.startsWith('http://localhost:')) {
        return callback(null, true);
      }
    }

    // Vérifier la liste des origines autorisées
    if (allowedOrigins.includes(cleanOrigin)) {
      return callback(null, true);
    }

    // Log pour debug en production
    console.warn(`⚠️ [CORS] Origin refusée: "${origin}" | Autorisées: [${allowedOrigins.join(', ')}]`);
    
    // En production, rejeter; en dev, autoriser quand même
    if (isProduction) {
      callback(new Error('CORS not allowed'));
    } else {
      callback(null, true);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// ===========================================
// RATE LIMITING - Protection contre brute-force et DDoS
// ===========================================

// En développement, limites plus souples
const isDev = process.env.NODE_ENV !== 'production';

// Rate limit général - 1000 req/15min en dev, 500/15min en production
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 1000 : (parseInt(process.env.RATE_LIMIT_MAX) || 500),
  message: {
    success: false,
    message: 'Trop de requêtes. Veuillez réessayer dans 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isDev, // Désactiver complètement en dev
});

// Rate limit strict pour login - 50/15min en dev, 20/15min en production
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 50 : 20, // Plus souple en dev
  message: {
    success: false,
    message: 'Trop de tentatives de connexion. Compte temporairement bloqué (15 min).',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Ne compte pas les requêtes réussies
});

// Rate limit pour création de compte - 20/heure en dev, 3/heure en production
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 heure
  max: isDev ? 20 : 3,
  message: {
    success: false,
    message: 'Trop de créations de compte. Veuillez réessayer dans 1 heure.',
  },
});

// Appliquer rate limit général à toutes les routes (désactivé en dev)
if (!isDev) {
  app.use(generalLimiter);
}

// Body Parser Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compression Middleware
app.use(compression());

// Logging Middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV
  });
});

// API Routes
const API_PREFIX = `/api/${process.env.API_VERSION || 'v1'}`;

// Auth routes avec rate limiting strict
app.use(`${API_PREFIX}/auth/login`, authLimiter);
app.use(`${API_PREFIX}/auth/register`, registerLimiter);
app.use(`${API_PREFIX}/auth`, authRoutes);

app.use(`${API_PREFIX}/tenants`, tenantRoutes);
app.use(`${API_PREFIX}/users`, userRoutes);
app.use(`${API_PREFIX}/licenses`, require('./routes/license.routes'));
app.use(`${API_PREFIX}/roles`, require('./routes/role.routes'));
app.use(`${API_PREFIX}/invoices`, invoiceRoutes);
app.use(`${API_PREFIX}/partners`, partnerRoutes);
app.use(`${API_PREFIX}/products`, productRoutes);
app.use(`${API_PREFIX}/expenses`, expenseRoutes);
app.use(`${API_PREFIX}/inventory`, inventoryRoutes);
app.use(`${API_PREFIX}/payments`, paymentRoutes);
app.use(`${API_PREFIX}/delivery-notes`, deliveryNoteRoutes);
app.use(`${API_PREFIX}/workflow`, workflowRoutes);
app.use(`${API_PREFIX}/dgi`, dgiRoutes);
app.use(`${API_PREFIX}/settings`, settingsRoutes);
app.use(`${API_PREFIX}/notifications`, notificationRoutes);
app.use(`${API_PREFIX}/api-credentials`, apiCredentialsRoutes);
app.use(`${API_PREFIX}/inventory-movements`, inventoryMovementRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl
  });
});

// Error Handler Middleware
app.use(errorHandler);

// Start Server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Test Database Connection
    await db.testConnection();
    console.log('✅ Database connected successfully');

    app.listen(PORT, () => {
      console.log(`🚀 Lumina ERP Backend running on port ${PORT}`);
      console.log(`📝 Environment: ${process.env.NODE_ENV}`);
      console.log(`🔗 API URL: http://localhost:${PORT}${API_PREFIX}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

module.exports = app;
