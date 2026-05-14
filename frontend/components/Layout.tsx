
import React, { useState, useEffect } from 'react';
import { sessionManager } from '../utils/sessionManager';
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  Package, 
  Settings, 
  ShieldCheck, 
  Menu, 
  Bell, 
  UserCircle,
  Sun,
  Moon,
  LogOut,
  ChevronLeft,
  Briefcase,
  Key,
  Wallet,
  RefreshCw,
  CreditCard,
  Truck,
  Building2
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { useData } from '../DataContext';
import { useTenantConfig } from '../TenantConfigContext';
import { useLanguage } from '../i18n/LanguageContext';
import { LanguageToggle } from './LanguageToggle';

interface LayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
}

interface SidebarItemProps {
  icon: React.ElementType;
  label: string;
  path: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
  isAction?: boolean;
}

const SidebarItem: React.FC<SidebarItemProps> = ({ icon: Icon, label, path, active, collapsed, onClick, isAction = false }) => (
  <button
    onClick={onClick}
    className={`flex items-center w-full p-3 mb-1 rounded-lg transition-all duration-200 group
      ${isAction
        ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
        : active 
            ? 'bg-primary-600 text-white shadow-md' 
            : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800'
      }`}
  >
    <Icon size={20} className={`${active && !isAction ? 'text-white' : isAction ? 'text-red-500' : 'text-gray-500 dark:text-gray-400'} min-w-[20px]`} />
    <span className={`ml-3 whitespace-nowrap overflow-hidden transition-all duration-300 ${collapsed ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
      {label}
    </span>
    {!collapsed && active && !isAction && (
      <div className="ml-auto w-1.5 h-1.5 rounded-full bg-white opacity-80" />
    )}
  </button>
);

export const Layout: React.FC<LayoutProps> = ({ children, onLogout }) => {
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage.getItem('lumina_theme') === 'dark';
        }
        return false;
    } catch {
        return false;
    }
  });
  
  // Get tenant auth context (for tenant users)
  const { currentUser, tenantId, logout: tenantLogout, hasAnyPermission } = useTenantAuth();
  const { companies, getFilteredApprovalNotifications, refreshNotifications } = useData();
  
  // State for refresh animation
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Get notifications for current user
  const allNotifications = getFilteredApprovalNotifications();
  const myNotifications = React.useMemo(() => {
    if (!currentUser) return [];
    
    return allNotifications.filter(notif => {
      // If assignedToUserId is defined, check if it matches current user
      if (notif.assignedToUserId) {
        return notif.assignedToUserId === currentUser.id;
      }
      
      // If assignedToRole is defined, check if user has that role
      if (notif.assignedToRole) {
        return currentUser.role === notif.assignedToRole;
      }
      
      // If no assignment specified, show to everyone (backwards compatibility)
      return true;
    });
  }, [allNotifications, currentUser]);
  
  // Manual refresh handler
  const handleRefreshNotifications = async () => {
    setIsRefreshing(true);
    await refreshNotifications();
    setTimeout(() => setIsRefreshing(false), 500); // Stop animation after 500ms
  };
  
  const tenantCompany = tenantId ? companies.find(c => c.id === tenantId) : null;
  
  // Get tenant configuration for dynamic menu
  const { getConfig } = useTenantConfig();
  const tenantConfig = tenantId ? getConfig(tenantId) : null;
  
  const navigate = useNavigate();
  const location = useLocation();
  
  // Handle logout for both admin and tenant users
  const handleLogout = () => {
    if (currentUser && tenantId) {
      // Tenant user logout
      tenantLogout();
      navigate('/login');
    } else {
      // Admin user logout
      onLogout();
    }
  };

  useEffect(() => {
    if (darkMode) {
        document.documentElement.classList.add('dark');
        try { if(window.localStorage) window.localStorage.setItem('lumina_theme', 'dark'); } catch {}
    } else {
        document.documentElement.classList.remove('dark');
        try { if(window.localStorage) window.localStorage.setItem('lumina_theme', 'light'); } catch {}
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  // Close notifications dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showNotifications && !target.closest('.relative')) {
        setShowNotifications(false);
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications]);

  // Auto-close notifications dropdown after 3 seconds
  useEffect(() => {
    if (showNotifications) {
      const timer = setTimeout(() => {
        setShowNotifications(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [showNotifications]);

  // Determine if user is a tenant (adjust paths accordingly)
  const isTenantUser = currentUser !== null && tenantId !== null;
  
  // Check if user is ROOT_ADMIN (admin space user) - Use sessionManager
  const isAdminSpaceUser = React.useMemo(() => {
    try {
      return sessionManager.isAdminSessionValid();
    } catch (e) {
      return false;
    }
  }, []);
  
  const pathPrefix = isTenantUser ? '/tenant' : isAdminSpaceUser ? '/admin' : '';
  const dashboardPath = isTenantUser ? '/tenant/dashboard' : isAdminSpaceUser ? '/admin' : '/';

  // Handle notification click - navigate to the appropriate module
  const handleNotificationClick = (notif: any) => {
    setShowNotifications(false);
    if (notif.entityType === 'EXPENSE' || notif.expenseId) {
      navigate(`${pathPrefix}/expenses`, { state: { openExpenseId: notif.expenseId } });
    } else {
      navigate(`${pathPrefix}/invoices`, { state: { openInvoiceId: notif.invoiceId } });
    }
  };
  
  // Check if user is ROOT_ADMIN - Use sessionManager
  const isRootAdmin = React.useMemo(() => {
    try {
      const adminSession = sessionManager.getAdminSession();
      if (adminSession) {
        return adminSession.role === 'ROOT_ADMIN';
      }
    } catch (e) {
      console.error('Error checking ROOT_ADMIN status:', e);
    }
    return false;
  }, []);

  // Permission mapping for each route
  const routePermissions: Record<string, string[]> = {
    'dashboard': ['dashboard.view'],
    'partners': ['partners.view', 'partners.create', 'partners.edit'],
    'invoices': ['invoices.sales.view', 'invoices.purchase.view', 'invoices.sales.create'],
    'delivery-notes': ['delivery.view', 'delivery.create'],
    'payments': ['payments.view', 'payments.create'],
    'inventory': ['inventory.products.view', 'inventory.stock.view'],
    'expenses': ['expenses.view', 'expenses.create'],
    'api-keys': ['apikeys.view', 'apikeys.create'],
    'settings': ['settings.company.view', 'settings.documents.view', 'settings.workflow.view'],
    'admin': ['admin.tenants.view'] // Only SaaS admins
  };

  // Check if user has permission to access a route
  const canAccessRoute = (route: string): boolean => {
    // � BYPASS: ROOT_ADMIN has ABSOLUTE ACCESS to everything
    if (isRootAdmin) {
      console.log(`🔑 canAccessRoute("${route}"): ROOT_ADMIN detected - ABSOLUTE ACCESS`);
      return true;
    }
    
    // Admin users (not tenant users) have full access
    if (!isTenantUser) {
      console.log(`🔓 canAccessRoute("${route}"): Non-tenant admin user, full access`);
      return true;
    }
    
    // For tenant users, check permissions
    const requiredPermissions = routePermissions[route];
    if (!requiredPermissions) {
      console.log(`🔓 canAccessRoute("${route}"): No permissions required, allowing`);
      return true; // No permissions required
    }
    
    const hasAccess = hasAnyPermission(requiredPermissions);
    console.log(`🔓 canAccessRoute("${route}"): Required [${requiredPermissions.join(', ')}], hasAccess=${hasAccess}`);
    return hasAccess;
  };

  // Generate menu items dynamically
  const allMenuItems = [
    { label: t('nav.dashboard'), icon: LayoutDashboard, path: dashboardPath, category: 'core', route: 'dashboard' },
    { label: t('nav.partners'), icon: Users, path: `${pathPrefix}/partners`, category: 'core', route: 'partners' },
    { label: t('nav.invoices'), icon: FileText, path: `${pathPrefix}/invoices`, category: 'financial', route: 'invoices' },
    { label: t('nav.deliveryNotes'), icon: Truck, path: `${pathPrefix}/delivery-notes`, category: 'operations', route: 'delivery-notes' },
    { label: t('nav.payments'), icon: CreditCard, path: `${pathPrefix}/payments`, category: 'financial', route: 'payments' },
    { label: t('nav.inventory'), icon: Package, path: `${pathPrefix}/inventory`, category: 'operations', route: 'inventory' },
    { label: t('nav.expenses'), icon: Wallet, path: `${pathPrefix}/expenses`, category: 'financial', route: 'expenses' },
    { label: t('nav.apiKeys'), icon: Key, path: `${pathPrefix}/api-keys`, category: 'admin', route: 'api-keys' },
    { label: t('nav.settings'), icon: Settings, path: `${pathPrefix}/settings`, category: 'admin', route: 'settings' },
    { label: t('nav.admin'), icon: ShieldCheck, path: `${pathPrefix}/administration`, category: 'admin', route: 'admin' },
  ];

  const menuItems = isRootAdmin
    ? // 🔑 ROOT_ADMIN: Show ALL menus with absolute access
      allMenuItems
    : isTenantUser && tenantConfig
    ? // Tenant user: Use dynamic configuration
      (() => {
        const beforeFilter = tenantConfig.routes;
        const enabledRoutes = beforeFilter.filter(route => route.enabled);
        
        // Map route.path -> translation key so sidebar labels follow the language switch
        const navKeyByPath: Record<string, string> = {
          'dashboard': 'nav.dashboard',
          'partners': 'nav.partners',
          'invoices': 'nav.invoices',
          'delivery-notes': 'nav.deliveryNotes',
          'payments': 'nav.payments',
          'inventory': 'nav.inventory',
          'expenses': 'nav.expenses',
          'api-keys': 'nav.apiKeys',
          'settings': 'nav.settings',
          'administration': 'nav.admin',
          'admin': 'nav.admin',
        };
        const mappedItems = enabledRoutes.map(route => {
          const IconComponent = (LucideIcons as any)[route.icon] || LayoutDashboard;
          const key = navKeyByPath[route.path];
          return {
            label: key ? t(key, route.label) : route.label,
            icon: IconComponent,
            path: `${pathPrefix}/${route.path}`,
            category: route.category,
            route: route.path
          };
        });
        
        const filteredItems = mappedItems.filter(item => canAccessRoute(item.route));
        
        return filteredItems;
      })()
    : // Non-tenant admin user: Use default static menu
      allMenuItems.filter(item => canAccessRoute(item.route)); // Filter by permissions

  return (
    <div className={`flex h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden ${darkMode ? 'dark' : ''}`}>
      {/* Sidebar */}
      <aside 
        className={`flex flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300 ${collapsed ? 'w-20' : 'w-64'} print:hidden`}
      >
        <div className="h-16 flex items-center justify-center border-b border-gray-200 dark:border-gray-700">
            {collapsed ? (
                <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center text-white font-bold">L</div>
            ) : (
                <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400 font-bold text-xl">
                    <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center text-white">L</div>
                    Lumina
                </div>
            )}
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 flex flex-col">
          <div className="mb-2 px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            {!collapsed && t('nav.modules')}
          </div>
          {menuItems.map((item) => (
            <SidebarItem
              key={item.path}
              icon={item.icon}
              label={item.label}
              path={item.path}
              active={location.pathname === item.path}
              collapsed={collapsed}
              onClick={() => navigate(item.path)}
            />
          ))}

          <div className="mt-auto">
             <div className="my-2 border-t border-gray-100 dark:border-gray-700"></div>
             <SidebarItem
                icon={LogOut}
                label={t('layout.signOut', 'Sign Out')}
                path="#"
                active={false}
                collapsed={collapsed}
                onClick={handleLogout}
                isAction={true}
             />
          </div>
        </div>

        <div className="p-3 border-t border-gray-200 dark:border-gray-700">
           <button 
             onClick={() => setCollapsed(!collapsed)}
             className="flex items-center justify-center w-full p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500"
           >
             {collapsed ? <Menu size={20} /> : <div className="flex items-center gap-2"><ChevronLeft size={16} /> <span>Collapse</span></div>}
           </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between px-6 z-10 print:hidden">
            <div className="flex items-center gap-4">
                {/* Show tenant company name if user is logged in as tenant */}
                {currentUser && tenantCompany ? (
                    <div className="flex items-center px-3 py-1.5 bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-emerald-900/20 dark:to-blue-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg text-sm font-medium text-emerald-700 dark:text-emerald-300">
                        <Building2 size={16} className="mr-2" />
                        {tenantCompany.name}
                        <span className="ml-2 px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 rounded text-xs font-semibold">
                            {tenantCompany.licenseTier}
                        </span>
                    </div>
                ) : (
                    <div className="hidden md:flex items-center px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded-full text-sm font-medium text-gray-600 dark:text-gray-300">
                        <Briefcase size={14} className="mr-2" />
                        Demo Company (Pro License)
                    </div>
                )}
            </div>

            <div className="flex items-center gap-4">
                <LanguageToggle variant="icon" />
                <button 
                    onClick={toggleDarkMode} 
                    className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                    title={darkMode ? t('common.lightMode') : t('common.darkMode')}
                    aria-label={darkMode ? t('common.lightMode') : t('common.darkMode')}
                >
                    {darkMode ? <Sun size={20} /> : <Moon size={20} />}
                </button>
                
                {/* Notifications Bell */}
                <div className="relative">
                  <button 
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors relative"
                  >
                    <Bell size={20} />
                    {myNotifications.length > 0 && (
                      <>
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border border-white dark:border-gray-800"></span>
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                          {myNotifications.length}
                        </span>
                      </>
                    )}
                  </button>
                  
                  {/* Notifications Dropdown */}
                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-96 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-50 max-h-[500px] overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                          {t('layout.notifications', 'Notifications')} ({myNotifications.length})
                        </h3>
                        <button
                          onClick={handleRefreshNotifications}
                          disabled={isRefreshing}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-all disabled:opacity-50"
                          title={t('layout.refreshNotifications', 'Rafraîchir les notifications')}
                        >
                          <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
                        </button>
                      </div>
                      
                      <div className="overflow-y-auto flex-1">
                        {myNotifications.length === 0 ? (
                          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                            <Bell size={48} className="mx-auto mb-3 opacity-30" />
                            <p>{t('layout.noNotifications', 'No notifications')}</p>
                          </div>
                        ) : (
                          <div className="divide-y divide-gray-100 dark:divide-gray-700">
                            {myNotifications.map(notif => {
                              const isExpense = notif.entityType === 'EXPENSE' || !!notif.expenseId;
                              return (
                              <div 
                                key={notif.id}
                                className="p-4"
                              >
                                <div className="flex items-start gap-3">
                                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                                    isExpense 
                                      ? 'bg-red-100 dark:bg-red-900/30' 
                                      : 'bg-amber-100 dark:bg-amber-900/30'
                                  }`}>
                                    {isExpense 
                                      ? <Wallet size={20} className="text-red-600 dark:text-red-400" />
                                      : <FileText size={20} className="text-amber-600 dark:text-amber-400" />
                                    }
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                                        isExpense
                                          ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                                          : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                                      }`}>
                                        {isExpense ? 'Dépense' : (notif.invoiceType || 'Facture')}
                                      </span>
                                      <span className="text-xs text-gray-400">•</span>
                                      <span className="text-xs font-mono text-gray-500 dark:text-gray-400">
                                        {isExpense ? notif.expenseReference : notif.invoiceReference}
                                      </span>
                                    </div>
                                    {!isExpense && notif.partnerName && (
                                      <p className="text-sm font-medium text-gray-900 dark:text-white mb-1">
                                        {notif.partnerName}
                                      </p>
                                    )}
                                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-2">
                                      {notif.message}
                                    </p>
                                    <div className="flex items-center justify-between">
                                      <span className="text-lg font-bold text-gray-900 dark:text-white">
                                        {notif.amount?.toLocaleString()} {notif.currency}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      
                      {/* Auto-refresh info */}
                      <div className="px-4 py-2 bg-blue-50 dark:bg-blue-900/20 border-t border-gray-200 dark:border-gray-700">
                        <p className="text-xs text-gray-600 dark:text-gray-400 flex items-center gap-2">
                          <RefreshCw size={12} />
                          <span>{t('layout.autoRefresh', 'Rafraîchissement automatique toutes les 5 secondes')}</span>
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 mx-2"></div>
                
                {/* User Profile Section */}
                <div className="flex items-center gap-3 cursor-pointer group relative">
                    <div className="text-right hidden md:block">
                        {currentUser ? (
                            <>
                                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                    {currentUser.name}
                                </div>
                                <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                                    <span className="inline-flex items-center px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded font-medium">
                                        {currentUser.role}
                                    </span>
                                    {tenantCompany && (
                                        <>
                                            <span>•</span>
                                            <span>{tenantCompany.name}</span>
                                        </>
                                    )}
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="text-sm font-medium text-gray-900 dark:text-gray-100">Jonathan Nkunga</div>
                                <div className="flex items-center gap-1 text-xs">
                                    <span className="inline-flex items-center px-2 py-0.5 bg-gradient-to-r from-orange-100 to-red-100 dark:from-orange-900/30 dark:to-red-900/30 text-orange-700 dark:text-orange-300 rounded font-bold border border-orange-300 dark:border-orange-700">
                                        🔑 ROOT ADMIN
                                    </span>
                                    <span className="text-gray-500 dark:text-gray-400">• GestApp</span>
                                </div>
                            </>
                        )}
                    </div>
                    <div className="w-9 h-9 bg-primary-100 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400 rounded-full flex items-center justify-center font-semibold text-sm border-2 border-primary-200 dark:border-primary-800">
                        {currentUser ? currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase() : 'JN'}
                    </div>
                </div>
            </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-6 scroll-smooth print:p-0">
          <div className="max-w-7xl mx-auto print:max-w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
