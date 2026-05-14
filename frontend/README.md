# 🎨 Lumina ERP - Frontend

React + TypeScript + Vite frontend for Lumina ERP SaaS platform.

## 📁 Structure

```
frontend/
├── components/               # React components
│   ├── Admin.tsx            # Admin dashboard
│   ├── ApiKeys.tsx          # API keys management
│   ├── Dashboard.tsx        # Main dashboard
│   ├── Invoices.tsx         # Invoice management
│   ├── Partners.tsx         # Client/Supplier management
│   ├── Products.tsx         # Product catalog (to be created)
│   ├── Expenses.tsx         # Expense tracking
│   ├── Inventory.tsx        # Inventory management
│   ├── Payments.tsx         # Payment processing
│   ├── DeliveryNotes.tsx    # Delivery notes
│   ├── Settings.tsx         # Settings
│   ├── Login.tsx            # Login page
│   ├── TenantLogin.tsx      # Tenant-specific login
│   ├── Layout.tsx           # Main layout
│   ├── TenantLayout.tsx     # Tenant layout
│   └── PdfGenerator*.ts     # PDF generation utilities
│
├── App.tsx                  # Main app component
├── index.tsx               # Entry point
├── DataContext.tsx         # Global state management
├── TenantAuthContext.tsx   # Authentication context
├── TenantConfigContext.tsx # Tenant configuration
├── types.ts                # TypeScript types
├── mockData.ts             # Mock data for development
├── MockDGIService.ts       # DGI mock service (dev only)
├── animations.css          # CSS animations
├── index.html              # HTML template
├── vite.config.ts          # Vite configuration
├── tsconfig.json           # TypeScript configuration
└── package.json            # Dependencies
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Configure Environment (Optional)

Create `.env` file:

```env
VITE_API_URL=http://localhost:5000/api/v1
```

### 3. Start Development Server

```bash
npm run dev
```

Frontend runs on: **http://localhost:5173**

## 🎨 Features

### ✅ Implemented
- 🏢 **Multi-tenant architecture** with subdomain routing
- 👤 **Authentication** (login/logout)
- 📊 **Dashboard** with stats and notifications
- 🧾 **Invoice Management** with approval workflow
- 🤝 **Partner Management** (clients & suppliers)
- 📦 **Product Catalog** management
- 💰 **Expense Tracking**
- 📋 **Inventory Management**
- 💳 **Payment Processing**
- 🚚 **Delivery Notes**
- ⚙️ **Settings** (company, documents, workflow)
- 🔔 **Real-time Notifications**
- 📱 **Fully Responsive Design**
- 🎨 **Modern UI** with Tailwind CSS
- 🔄 **DGI Integration** (mock service for development)

### 🚧 Pending Backend Integration
- Connect to real API endpoints (replace mock data)
- Replace `MockDGIService` with real backend calls
- Implement JWT token management
- Add error handling for API calls
- Implement loading states

## 🎯 Routing

### System Admin Routes
- `/` - System admin login
- `/admin` - System admin dashboard
- `/admin/tenants` - Tenant management
- `/admin/api-keys` - API keys management

### Tenant Routes (Multi-tenant)
- `/tenant/:tenantId` - Tenant login
- `/tenant/:tenantId/dashboard` - Tenant dashboard
- `/tenant/:tenantId/invoices` - Invoice management
- `/tenant/:tenantId/partners` - Partner management
- `/tenant/:tenantId/products` - Product management
- `/tenant/:tenantId/expenses` - Expense tracking
- `/tenant/:tenantId/inventory` - Inventory management
- `/tenant/:tenantId/payments` - Payment processing
- `/tenant/:tenantId/delivery-notes` - Delivery notes
- `/tenant/:tenantId/settings` - Settings

## 🎨 UI Components

### Layout
- `Layout` - System admin layout with sidebar
- `TenantLayout` - Tenant layout with navigation

### Pages
- `Dashboard` - Main dashboard with stats
- `Invoices` - Invoice list, create, edit, approval
- `Partners` - Client/Supplier management
- `Expenses` - Expense tracking
- `Inventory` - Stock management
- `Payments` - Payment processing
- `DeliveryNotes` - Delivery note management
- `Settings` - Company and document settings

### Utilities
- `PdfGenerator` - Generate invoice PDFs
- `PdfGeneratorDeliveryNote` - Generate delivery note PDFs
- `MockDGIService` - Mock DGI API (development only)

## 📱 Responsive Design

The application is fully responsive with Tailwind CSS breakpoints:

- **sm:** >= 640px
- **md:** >= 768px
- **lg:** >= 1024px
- **xl:** >= 1280px
- **2xl:** >= 1536px

All components follow mobile-first design principles.

## 🔐 Authentication Flow

1. User navigates to `/tenant/:tenantId`
2. Enters email and password
3. Backend validates credentials and returns JWT token
4. Token stored in `TenantAuthContext`
5. All API requests include `Authorization: Bearer <token>` header
6. Protected routes check authentication status
7. Logout clears token and redirects to login

## 📊 State Management

### DataContext
Global state management for:
- Companies (tenants)
- Invoices
- Partners
- Products
- Expenses
- Inventory
- Payments
- Delivery notes
- Settings

### TenantAuthContext
Authentication state:
- Current user
- JWT token
- Login/logout functions
- Permission checks

### TenantConfigContext
Tenant configuration:
- Company settings
- Document settings
- Workflow rules
- DGI configuration

## 🎨 Styling

- **Tailwind CSS** - Utility-first CSS framework
- **Lucide React** - Icon library
- **Custom animations** - Smooth transitions and effects
- **Responsive design** - Mobile-first approach

### Color Palette
- Primary: Indigo (`#6366f1`)
- Secondary: Purple (`#8b5cf6`)
- Success: Green (`#10b981`)
- Warning: Orange (`#f59e0b`)
- Danger: Red (`#ef4444`)

## 🔄 DGI Integration

### Development (Mock Service)
Currently using `MockDGIService.ts` for development:
- Simulates DGI API responses
- No real HTTP requests
- Stores data in localStorage
- Configurable success rate

### Production (Real API)
When backend is ready:
1. Replace `MockDGIService` with real API calls
2. Use backend endpoint: `POST /api/v1/dgi/normalize`
3. Backend handles DGI API credentials securely
4. Frontend receives normalized invoice data

## 📦 Dependencies

### Core
- **react** - UI library
- **react-dom** - React DOM renderer
- **react-router-dom** - Routing
- **typescript** - Type safety

### UI & Styling
- **tailwindcss** - CSS framework
- **lucide-react** - Icons

### Utilities
- **jspdf** - PDF generation
- **date-fns** - Date manipulation

### Dev Tools
- **vite** - Build tool
- **@vitejs/plugin-react** - React plugin
- **typescript** - Type checking

## 🏗️ Building for Production

```bash
# Build
npm run build

# Preview build
npm run preview

# Build output in dist/
```

## 🧪 Testing

```bash
# Run tests (when implemented)
npm test
```

## 📝 TODO: Backend Integration

### High Priority
- [ ] Replace mock data with real API calls
- [ ] Implement JWT token management
- [ ] Add axios for HTTP requests
- [ ] Error handling for API failures
- [ ] Loading states for async operations

### API Integration Checklist
- [ ] Authentication API
  - [ ] Login endpoint
  - [ ] Logout endpoint
  - [ ] Token refresh
- [ ] Invoice API
  - [ ] List invoices
  - [ ] Create invoice
  - [ ] Update invoice
  - [ ] Delete invoice
  - [ ] Approve invoice
- [ ] Partner API
  - [ ] CRUD operations
- [ ] Product API
  - [ ] CRUD operations
- [ ] Expense API
  - [ ] CRUD operations
- [ ] Inventory API
  - [ ] Stock movements
- [ ] Payment API
  - [ ] CRUD operations
- [ ] DGI API
  - [ ] Normalize invoice
  - [ ] Get status

## 🚀 Deployment

### Vercel
```bash
npm run build
vercel --prod
```

### Netlify
```bash
npm run build
netlify deploy --prod --dir=dist
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 5173
CMD ["npm", "run", "preview"]
```

## 📞 Support

For issues or questions, please open an issue on GitHub.

---

**Built with React + TypeScript + Vite + Tailwind CSS**
