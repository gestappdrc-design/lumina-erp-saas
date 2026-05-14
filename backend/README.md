# 🔧 Lumina ERP - Backend API

Node.js + Express + MariaDB backend for Lumina ERP SaaS platform.

## 📁 Structure

```
backend/
├── config/
│   └── database.js          # MariaDB connection configuration
├── database/
│   └── schema.sql          # Database schema (19 tables)
├── controllers/            # Business logic (to be created)
├── routes/                # API routes (to be created)
├── middleware/            # Auth, validation, etc. (to be created)
├── models/               # Database models (to be created)
├── services/             # Business services (to be created)
├── utils/                # Utility functions (to be created)
├── server.js             # Express server entry point
├── package.json          # Dependencies
└── .env                  # Environment variables (create from .env.example)
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and configure:

```env
# Database
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=lumina_erp

# Server
PORT=5000
NODE_ENV=development

# JWT
JWT_SECRET=your-super-secret-key
JWT_EXPIRE=30d
```

### 3. Setup Database

```bash
# Create database
mysql -u root -p -e "CREATE DATABASE lumina_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# Import schema
mysql -u root -p lumina_erp < database/schema.sql

# Or use npm script
npm run migrate
```

### 4. Start Server

```bash
# Development (with nodemon)
npm run dev

# Production
npm start
```

Server runs on: **http://localhost:5000**

## 📡 API Endpoints

### Health Check
- `GET /health` - Server health status

### Authentication
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/logout` - User logout
- `POST /api/v1/auth/refresh` - Refresh JWT token

### Tenants
- `GET /api/v1/tenants` - List all tenants
- `POST /api/v1/tenants` - Create new tenant
- `GET /api/v1/tenants/:id` - Get tenant details
- `PUT /api/v1/tenants/:id` - Update tenant
- `DELETE /api/v1/tenants/:id` - Delete tenant

### Users
- `GET /api/v1/users` - List users (tenant-scoped)
- `POST /api/v1/users` - Create user
- `GET /api/v1/users/:id` - Get user details
- `PUT /api/v1/users/:id` - Update user
- `DELETE /api/v1/users/:id` - Delete user

### Invoices
- `GET /api/v1/invoices` - List invoices
- `POST /api/v1/invoices` - Create invoice
- `GET /api/v1/invoices/:id` - Get invoice details
- `PUT /api/v1/invoices/:id` - Update invoice
- `DELETE /api/v1/invoices/:id` - Delete invoice
- `POST /api/v1/invoices/:id/approve` - Approve invoice

### Partners (Clients & Suppliers)
- `GET /api/v1/partners` - List partners
- `POST /api/v1/partners` - Create partner
- `GET /api/v1/partners/:id` - Get partner details
- `PUT /api/v1/partners/:id` - Update partner
- `DELETE /api/v1/partners/:id` - Delete partner

### Products
- `GET /api/v1/products` - List products
- `POST /api/v1/products` - Create product
- `GET /api/v1/products/:id` - Get product details
- `PUT /api/v1/products/:id` - Update product
- `DELETE /api/v1/products/:id` - Delete product

### Expenses
- `GET /api/v1/expenses` - List expenses
- `POST /api/v1/expenses` - Create expense
- `GET /api/v1/expenses/:id` - Get expense details
- `PUT /api/v1/expenses/:id` - Update expense
- `DELETE /api/v1/expenses/:id` - Delete expense

### Inventory
- `GET /api/v1/inventory` - List inventory
- `POST /api/v1/inventory/movement` - Record inventory movement
- `GET /api/v1/inventory/:productId` - Get product inventory

### Payments
- `GET /api/v1/payments` - List payments
- `POST /api/v1/payments` - Create payment
- `GET /api/v1/payments/:id` - Get payment details

### Delivery Notes
- `GET /api/v1/delivery-notes` - List delivery notes
- `POST /api/v1/delivery-notes` - Create delivery note
- `GET /api/v1/delivery-notes/:id` - Get delivery note details

### Workflow (Approval)
- `GET /api/v1/workflow/rules` - List workflow rules
- `POST /api/v1/workflow/rules` - Create workflow rule
- `GET /api/v1/workflow/notifications` - List approval notifications
- `POST /api/v1/workflow/approve/:invoiceId` - Approve invoice

### DGI Integration
- `POST /api/v1/dgi/normalize` - Normalize invoice with DGI
- `GET /api/v1/dgi/config` - Get DGI configuration
- `PUT /api/v1/dgi/config` - Update DGI configuration
- `GET /api/v1/dgi/status/:invoiceId` - Get normalization status

### Settings
- `GET /api/v1/settings/company` - Get company settings
- `PUT /api/v1/settings/company` - Update company settings
- `GET /api/v1/settings/documents` - Get document settings
- `PUT /api/v1/settings/documents` - Update document settings

## 🔐 Authentication

All API endpoints (except `/auth/login` and `/auth/register`) require JWT authentication.

Include JWT token in request headers:

```
Authorization: Bearer <your_jwt_token>
```

## 🏢 Multi-Tenant Architecture

- Each request is automatically scoped to the authenticated user's tenant
- `tenantId` is extracted from JWT token
- All database queries filter by `tenant_id`
- Tenant isolation enforced at middleware level

## 📊 Database Schema

**19 Tables:**

1. `tenants` - Organizations
2. `users` - User accounts
3. `partners` - Clients & Suppliers
4. `products` - Product catalog
5. `invoices` - Invoices/Quotes/Orders
6. `invoice_items` - Invoice line items
7. `expenses` - Expenses
8. `inventory` - Stock levels
9. `inventory_movements` - Stock movements
10. `payments` - Payments
11. `delivery_notes` - Delivery notes
12. `delivery_note_items` - Delivery note items
13. `company_settings` - Company info
14. `document_settings` - Document numbering
15. `dgi_config` - DGI API config
16. `normalized_invoices` - DGI normalized invoices
17. `workflow_rules` - Approval rules
18. `approval_notifications` - Notifications
19. `approval_history` - Approval history

## 🛡️ Security Features

- **Helmet** - Security HTTP headers
- **CORS** - Cross-origin resource sharing
- **bcrypt** - Password hashing
- **JWT** - Token-based authentication
- **express-validator** - Input validation
- **express-rate-limit** - Rate limiting
- **SQL injection protection** - Parameterized queries

## 📝 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment | `development` |
| `PORT` | Server port | `5000` |
| `DB_HOST` | Database host | `localhost` |
| `DB_PORT` | Database port | `3306` |
| `DB_USER` | Database user | `root` |
| `DB_PASSWORD` | Database password | - |
| `DB_NAME` | Database name | `lumina_erp` |
| `JWT_SECRET` | JWT secret key | - |
| `JWT_EXPIRE` | JWT expiration | `30d` |
| `CORS_ORIGIN` | CORS origin | `http://localhost:5173` |
| `DGI_API_URL` | DGI API URL | - |

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## 📦 Dependencies

### Core
- **express** - Web framework
- **mysql2** - MariaDB driver
- **dotenv** - Environment variables

### Security
- **helmet** - Security headers
- **cors** - CORS support
- **bcryptjs** - Password hashing
- **jsonwebtoken** - JWT tokens

### Validation & Utils
- **express-validator** - Input validation
- **express-rate-limit** - Rate limiting
- **compression** - Response compression
- **morgan** - HTTP logging
- **uuid** - UUID generation
- **axios** - HTTP client

## 🚀 Deployment

### Production Checklist

- [ ] Change default admin password
- [ ] Set strong `JWT_SECRET`
- [ ] Configure production database
- [ ] Set `NODE_ENV=production`
- [ ] Enable HTTPS
- [ ] Configure firewall
- [ ] Set up database backups
- [ ] Configure monitoring
- [ ] Set up logging
- [ ] Configure DGI API credentials

### PM2 (Process Manager)

```bash
# Install PM2
npm install -g pm2

# Start server
pm2 start server.js --name lumina-erp-backend

# View logs
pm2 logs lumina-erp-backend

# Restart
pm2 restart lumina-erp-backend
```

## 📞 Support

For issues or questions, please open an issue on GitHub.

---

**Built with Node.js + Express + MariaDB**
