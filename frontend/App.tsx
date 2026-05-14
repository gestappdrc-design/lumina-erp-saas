
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import TenantLogin from './components/TenantLogin';
import TenantLayout from './components/TenantLayout';
import { ChangePassword } from './components/ChangePassword';
import { DataProvider } from './DataContext';
import { TenantAuthProvider, useTenantAuth } from './services/TenantAuthContextAPI';
import { TenantConfigProvider, useTenantConfig } from './TenantConfigContext';
import { LanguageProvider } from './i18n/LanguageContext';
import { sessionManager, isTokenExpired } from './utils/sessionManager';
import { tokenManager } from './services/api';
import { LicenseTier } from './types';

// Route-level code splitting — heavy feature modules are loaded on demand.
const InvoicesModule = lazy(() => import('./components/Invoices').then(m => ({ default: m.InvoicesModule })));
const InventoryModule = lazy(() => import('./components/Inventory').then(m => ({ default: m.InventoryModule })));
const PartnersModule = lazy(() => import('./components/Partners').then(m => ({ default: m.PartnersModule })));
const AdminModule = lazy(() => import('./components/Admin').then(m => ({ default: m.AdminModule })));
const SettingsModule = lazy(() => import('./components/Settings').then(m => ({ default: m.SettingsModule })));
const ApiKeysModule = lazy(() => import('./components/ApiKeys').then(m => ({ default: m.ApiKeysModule })));
const ExpensesModule = lazy(() => import('./components/Expenses').then(m => ({ default: m.ExpensesModule })));
const PaymentsModule = lazy(() => import('./components/Payments').then(m => ({ default: m.PaymentsModule })));
const DeliveryNotesModule = lazy(() => import('./components/DeliveryNotes').then(m => ({ default: m.DeliveryNotesModule })));

const RouteFallback: React.FC = () => (
  <div className="flex items-center justify-center h-screen">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
  </div>
);

// ============================================================================
// DYNAMIC TENANT ROUTES
// ============================================================================

// Map of available module components
const MODULE_COMPONENTS: Record<string, React.ComponentType> = {
  'Dashboard': Dashboard,
  'PartnersModule': PartnersModule,
  'InvoicesModule': InvoicesModule,
  'DeliveryNotesModule': DeliveryNotesModule,
  'InventoryModule': InventoryModule,
  'ExpensesModule': ExpensesModule,
  'PaymentsModule': PaymentsModule,
  'ApiKeysModule': ApiKeysModule,
  'SettingsModule': SettingsModule
};

const DynamicTenantRoutes: React.FC = () => {
  const { tenantId, currentUser } = useTenantAuth();
  const { getConfig, initializeConfig } = useTenantConfig();
  
  // Initialize config if tenant is logged in but has no config
  useEffect(() => {
    if (tenantId && currentUser && !getConfig(tenantId)) {
      // Determine license tier from user's tenant subscription (if available)
      // Default to TRIAL for now - this should be fetched from the backend
      console.log('🔧 Initializing tenant configuration for', tenantId);
      initializeConfig(tenantId, LicenseTier.TRIAL);
    }
  }, [tenantId, currentUser, getConfig, initializeConfig]);
  
  const config = tenantId ? getConfig(tenantId) : null;
  
  // 👑 ROOT_ADMIN and Admin users get ALL routes regardless of tenant config
  const isAdmin = currentUser?.role === 'Admin' || currentUser?.role === 'ROOT_ADMIN' || currentUser?.role === 'ADMIN';
  
  console.log(`🔀 DynamicTenantRoutes: tenantId=${tenantId}, user=${currentUser?.name}, role=${currentUser?.role}, isAdmin=${isAdmin}`);
  
  // If no config and not admin, show loading or redirect
  if (!config && !isAdmin && tenantId) {
    console.log('⏳ Waiting for tenant config to be initialized...');
    return <div className="flex items-center justify-center h-screen">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>;
  }
  
  // If still no config and no tenantId, redirect to login
  if (!config && !isAdmin && !tenantId) {
    console.log('⚠️ No tenant config found and user is not admin, redirecting to login');
    return <Navigate to="/login" replace />;
  }
  
  // Full route list for Admin/ROOT_ADMIN users
  const allRoutes = [
    { path: 'dashboard', module: 'Dashboard' },
    { path: 'partners', module: 'PartnersModule' },
    { path: 'invoices', module: 'InvoicesModule' },
    { path: 'delivery-notes', module: 'DeliveryNotesModule' },
    { path: 'payments', module: 'PaymentsModule' },
    { path: 'inventory', module: 'InventoryModule' },
    { path: 'expenses', module: 'ExpensesModule' },
    { path: 'api-keys', module: 'ApiKeysModule' },
    { path: 'settings', module: 'SettingsModule' },
  ];
  
  // Admin users get all routes, regular users get filtered routes based on config
  const routesToRender = isAdmin 
    ? allRoutes 
    : (config?.routes?.filter(route => route.enabled) || []);
  
  console.log(`🔀 DynamicTenantRoutes: routesToRender count=${routesToRender.length}`, routesToRender.map(r => r.path));
  
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {routesToRender.map((route, index) => {
          const Component = MODULE_COMPONENTS[route.module] || Dashboard;
          return <Route key={index} path={route.path} element={<Component />} />;
        })}
        <Route path="*" element={<Navigate to="/tenant/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing admin session with expiration validation
    try {
      if (typeof window !== 'undefined') {
        const auth = window.localStorage.getItem('lumina_auth');
        
        // Vérifier si la session admin est valide (pas expirée)
        const isSessionValid = sessionManager.isAdminSessionValid();
        
        // Vérifier si le token JWT est valide
        const token = tokenManager.get();
        const isTokenValid = token && !isTokenExpired(token);
        
        if (auth === 'true' && isSessionValid && isTokenValid) {
          console.log('✅ Session valide trouvée');
          setIsAuthenticated(true);
        } else if (auth === 'true') {
          // Only clear ADMIN session if lumina_auth was set but invalid
          // Don't touch tenant tokens (lumina_auth_token)
          console.log('🔒 Session admin expirée, nettoyage admin uniquement...');
          sessionManager.clearAdminSession();
          window.localStorage.removeItem('lumina_auth');
          setIsAuthenticated(false);
        } else {
          // No admin session, don't touch anything
          setIsAuthenticated(false);
        }
      }
    } catch (e) {
      console.warn("Auth storage check failed:", e);
    }
    setIsLoading(false);
  }, []);

  // Track user activity to update session lastActivity timestamp
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleActivity = () => {
      if (sessionManager.isAdminSessionValid()) {
        sessionManager.updateActivity();
      }
    };

    // Track various user interactions
    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('click', handleActivity);
    window.addEventListener('keypress', handleActivity);
    window.addEventListener('scroll', handleActivity);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('keypress', handleActivity);
      window.removeEventListener('scroll', handleActivity);
    };
  }, [isAuthenticated]);

  // Periodic session validity check (every 60 seconds)
  useEffect(() => {
    if (!isAuthenticated) return;

    const intervalId = setInterval(() => {
      const token = tokenManager.get();
      
      // Check if session or token expired
      if (!sessionManager.isAdminSessionValid() || (token && isTokenExpired(token))) {
        console.log('🔒 Session ou token expiré, déconnexion automatique');
        handleLogout();
      }
    }, 60000); // Check every minute

    return () => clearInterval(intervalId);
  }, [isAuthenticated]);

  const handleLogin = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('lumina_auth', 'true');
      }
    } catch (e) {
      // Ignore
    }
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    try {
      if (typeof window !== 'undefined') {
        // Clear all session data using sessionManager
        sessionManager.clearAdminSession();
        tokenManager.remove();
        window.localStorage.removeItem('lumina_auth');
        console.log('🔓 Déconnexion - toutes les sessions effacées');
      }
    } catch (e) {
      console.warn('Erreur lors de la déconnexion:', e);
    }
    setIsAuthenticated(false);
  };

  if (isLoading) return null;

  return (
    <TenantAuthProvider>
      <TenantConfigProvider>
        <DataProvider>
          <LanguageProvider>
          <HashRouter>
            <Routes>
              {/* 🏠 PAGE PAR DÉFAUT - Connexion unifiée (admin + tenant) */}
              <Route path="/" element={<TenantLogin onAdminLogin={handleLogin} />} />

              {/* Alias de compatibilité — tout pointe vers la page de connexion unifiée */}
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="/admin-login" element={<Navigate to="/" replace />} />

              {/* 🔐 Change Password Route (Outside TenantLayout - No sidebar) */}
              <Route path="/tenant/change-password" element={<ChangePassword />} />

              {/* 🏢 Tenant Protected Routes - DYNAMIC (Espace Entreprise) */}
              <Route path="/tenant" element={<TenantLayout />}>
                <Route path="*" element={<DynamicTenantRoutes />} />
              </Route>

              {/* 🔐 Admin Protected Routes (Espace Admin) */}
              <Route 
                path="/admin/*" 
                element={
                  isAuthenticated ? (
                    <Layout onLogout={handleLogout}>
                      <Suspense fallback={<RouteFallback />}>
                        <Routes>
                          <Route path="/" element={<Dashboard />} />
                          <Route path="/partners" element={<PartnersModule />} />
                          <Route path="/invoices" element={<InvoicesModule />} />
                          <Route path="/delivery-notes" element={<DeliveryNotesModule />} />
                          <Route path="/inventory" element={<InventoryModule />} />
                          <Route path="/expenses" element={<ExpensesModule />} />
                          <Route path="/payments" element={<PaymentsModule />} />
                          <Route path="/api-keys" element={<ApiKeysModule />} />
                          <Route path="/settings" element={<SettingsModule />} />
                          <Route path="/administration" element={<AdminModule />} />
                          <Route path="*" element={<Navigate to="/admin" replace />} />
                        </Routes>
                      </Suspense>
                    </Layout>
                  ) : (
                    <Navigate to="/" replace />
                  )
                } 
              />
            </Routes>
          </HashRouter>
          </LanguageProvider>
        </DataProvider>
      </TenantConfigProvider>
    </TenantAuthProvider>
  );
};

export default App;
