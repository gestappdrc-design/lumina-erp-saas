import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { LicenseTier } from './types';

// ============================================================================
// INTERFACES & TYPES
// ============================================================================

export interface RouteConfig {
  id: string;
  path: string;
  module: string; // Nom du composant React (ex: 'Dashboard', 'PartnersModule')
  icon: string; // Nom de l'icône Lucide (ex: 'LayoutDashboard', 'Users')
  label: string;
  enabled: boolean;
  requiredLicense?: LicenseTier[];
  requiredPermission?: string;
  category?: 'core' | 'financial' | 'operations' | 'admin';
}

export interface TenantConfiguration {
  tenantId: string;
  licenseTier: LicenseTier;
  
  // Routes/modules disponibles pour ce tenant
  routes: RouteConfig[];
  
  // Configuration du menu
  menu: {
    grouping: 'by-category' | 'flat';
    customOrder?: string[]; // IDs des routes dans l'ordre souhaité
  };
  
  // Permissions spécifiques (en plus des 128 de base)
  customPermissions?: string[];
  
  // Features activées selon la licence
  enabledFeatures: string[];
  
  // Configuration métier optionnelle
  businessConfig?: {
    industry?: 'general' | 'restaurant' | 'retail' | 'services' | 'manufacturing';
    customModules?: string[];
  };
  
  // Métadonnées
  createdAt: string;
  updatedAt: string;
}

interface TenantConfigContextType {
  configs: Record<string, TenantConfiguration>;
  getConfig: (tenantId: string) => TenantConfiguration | null;
  updateConfig: (tenantId: string, config: Partial<TenantConfiguration>) => void;
  initializeConfig: (tenantId: string, licenseTier: LicenseTier) => TenantConfiguration;
  getAvailableModules: (licenseTier: LicenseTier) => RouteConfig[];
}

// ============================================================================
// CONTEXT
// ============================================================================

const TenantConfigContext = createContext<TenantConfigContextType | undefined>(undefined);

export const useTenantConfig = () => {
  const context = useContext(TenantConfigContext);
  if (!context) {
    throw new Error('useTenantConfig must be used within TenantConfigProvider');
  }
  return context;
};

// ============================================================================
// MODULES DISPONIBLES PAR LICENCE
// ============================================================================

const getModulesByLicense = (tier: LicenseTier): RouteConfig[] => {
  // Modules de base (TRIAL)
  const baseModules: RouteConfig[] = [
    {
      id: 'dashboard',
      path: 'dashboard',
      module: 'Dashboard',
      icon: 'LayoutDashboard',
      label: 'Dashboard',
      enabled: true,
      category: 'core'
    },
    {
      id: 'partners',
      path: 'partners',
      module: 'PartnersModule',
      icon: 'Users',
      label: 'Partners',
      enabled: true,
      requiredPermission: 'partners.view',
      category: 'core'
    },
    {
      id: 'invoices',
      path: 'invoices',
      module: 'InvoicesModule',
      icon: 'FileText',
      label: 'Invoices & Orders',
      enabled: true,
      requiredPermission: 'invoices.sales.view',
      category: 'financial'
    }
  ];

  // Modules BASIC (+ delivery, inventory, payments, expenses)
  const basicModules: RouteConfig[] = [
    ...baseModules,
    {
      id: 'delivery-notes',
      path: 'delivery-notes',
      module: 'DeliveryNotesModule',
      icon: 'Truck',
      label: 'Delivery Notes',
      enabled: true,
      requiredPermission: 'delivery.view',
      requiredLicense: [LicenseTier.BASIC, LicenseTier.PRO, LicenseTier.ENTERPRISE],
      category: 'operations'
    },
    {
      id: 'inventory',
      path: 'inventory',
      module: 'InventoryModule',
      icon: 'Package',
      label: 'Inventory',
      enabled: true,
      requiredPermission: 'inventory.view',
      requiredLicense: [LicenseTier.BASIC, LicenseTier.PRO, LicenseTier.ENTERPRISE],
      category: 'operations'
    },
    {
      id: 'payments',
      path: 'payments',
      module: 'PaymentsModule',
      icon: 'CreditCard',
      label: 'Payments',
      enabled: true,
      requiredPermission: 'payments.view',
      requiredLicense: [LicenseTier.BASIC, LicenseTier.PRO, LicenseTier.ENTERPRISE],
      category: 'financial'
    },
    {
      id: 'expenses',
      path: 'expenses',
      module: 'ExpensesModule',
      icon: 'Wallet',
      label: 'Expenses',
      enabled: true,
      requiredPermission: 'expenses.view',
      requiredLicense: [LicenseTier.BASIC, LicenseTier.PRO, LicenseTier.ENTERPRISE],
      category: 'financial'
    }
  ];

  // Modules PRO (+ API keys)
  const proModules: RouteConfig[] = [
    ...basicModules,
    {
      id: 'api-keys',
      path: 'api-keys',
      module: 'ApiKeysModule',
      icon: 'Key',
      label: 'API Keys',
      enabled: true,
      requiredLicense: [LicenseTier.PRO, LicenseTier.ENTERPRISE],
      category: 'admin'
    }
  ];

  // Modules ENTERPRISE (+ settings)
  const enterpriseModules: RouteConfig[] = [
    ...proModules,
    {
      id: 'settings',
      path: 'settings',
      module: 'SettingsModule',
      icon: 'Settings',
      label: 'Settings',
      enabled: true,
      requiredLicense: [LicenseTier.ENTERPRISE],
      category: 'admin'
    }
  ];

  // ⚠️ IMPORTANT: Retourner TOUS les modules (ENTERPRISE) pour chaque tenant
  // La licence ne contrôle que la temporalité (date d'expiration)
  // Le filtrage d'accès se fait UNIQUEMENT par les permissions des rôles
  return enterpriseModules;
};

// ============================================================================
// FEATURES PAR LICENCE
// ============================================================================

const getEnabledFeatures = (tier: LicenseTier): string[] => {
  const baseFeatures = ['invoice_management', 'partner_management', 'basic_reporting'];
  const basicFeatures = [...baseFeatures, 'inventory', 'delivery_notes', 'payment_tracking', 'expense_management'];
  const proFeatures = [...basicFeatures, 'api_access', 'advanced_reporting', 'custom_workflows'];
  const enterpriseFeatures = [...proFeatures, 'white_labeling', 'custom_integrations', 'sso', 'advanced_settings'];

  switch (tier) {
    case LicenseTier.TRIAL:
      return baseFeatures;
    case LicenseTier.BASIC:
      return basicFeatures;
    case LicenseTier.PRO:
      return proFeatures;
    case LicenseTier.ENTERPRISE:
      return enterpriseFeatures;
    default:
      return baseFeatures;
  }
};

// ============================================================================
// PROVIDER
// ============================================================================

export const TenantConfigProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [configs, setConfigs] = useState<Record<string, TenantConfiguration>>({});

  // Charger les configurations depuis localStorage au démarrage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('tenant_configurations');
      if (saved) {
        const parsed = JSON.parse(saved);
        setConfigs(parsed);
        console.log(`✅ Loaded ${Object.keys(parsed).length} tenant configurations from storage`);
      }
    } catch (error) {
      console.error('❌ Failed to load tenant configurations:', error);
    }
  }, []);

  // Sauvegarder dans localStorage à chaque changement
  useEffect(() => {
    if (Object.keys(configs).length > 0) {
      try {
        localStorage.setItem('tenant_configurations', JSON.stringify(configs));
      } catch (error) {
        console.error('❌ Failed to save tenant configurations:', error);
      }
    }
  }, [configs]);

  const getConfig = (tenantId: string): TenantConfiguration | null => {
    return configs[tenantId] || null;
  };

  const updateConfig = (tenantId: string, updates: Partial<TenantConfiguration>) => {
    setConfigs(prev => ({
      ...prev,
      [tenantId]: {
        ...(prev[tenantId] || {} as TenantConfiguration),
        ...updates,
        updatedAt: new Date().toISOString()
      }
    }));
  };

  const initializeConfig = (tenantId: string, licenseTier: LicenseTier): TenantConfiguration => {
    const routes = getModulesByLicense(licenseTier);
    
    const config: TenantConfiguration = {
      tenantId,
      licenseTier,
      routes,
      menu: {
        grouping: 'by-category'
      },
      enabledFeatures: getEnabledFeatures(licenseTier),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setConfigs(prev => ({
      ...prev,
      [tenantId]: config
    }));

    console.log(`✅ Configuration initialized for tenant ${tenantId}`);
    console.log(`   License: ${licenseTier}`);
    console.log(`   Modules: ${routes.length} (${routes.map(r => r.label).join(', ')})`);
    console.log(`   Features: ${config.enabledFeatures.length}`);

    return config;
  };

  const getAvailableModules = (licenseTier: LicenseTier): RouteConfig[] => {
    return getModulesByLicense(licenseTier);
  };

  return (
    <TenantConfigContext.Provider value={{ configs, getConfig, updateConfig, initializeConfig, getAvailableModules }}>
      {children}
    </TenantConfigContext.Provider>
  );
};
