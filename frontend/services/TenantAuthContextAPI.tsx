/**
 * Backend-connected TenantAuthContext
 * This version uses the real API instead of localStorage
 */
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { TenantUser } from '../types';
import { authAPI, tokenManager } from './api';
import { hasPermissionBit, hasAnyPermissionBit, getPermissionsFromBitfield } from '../utils/permissions';

interface LoginResult {
  success: boolean;
  message?: string;
  requiresPasswordChange?: boolean;
}

interface TenantAuthContextType {
  currentUser: TenantUser | null;
  tenantId: string | null;
  login: (email: string, password: string, tenantName?: string, username?: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  getUserPermissions: () => string[];
  lastActivityTime: number;
  sessionTimeout: number;
  extendSession: () => void;
  refreshUser: () => Promise<void>;
}

const TenantAuthContext = createContext<TenantAuthContextType | undefined>(undefined);

export const useTenantAuth = () => {
  const context = useContext(TenantAuthContext);
  if (!context) {
    throw new Error('useTenantAuth must be used within TenantAuthProvider');
  }
  return context;
};

interface TenantAuthProviderProps {
  children: ReactNode;
}

export const TenantAuthProvider: React.FC<TenantAuthProviderProps> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<TenantUser | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastActivityTime, setLastActivityTime] = useState<number>(Date.now());

  // Session timeout: 30 minutes of inactivity (aligned with JWT expiry)
  const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes

  // Restore session from token on mount
  useEffect(() => {
    const restoreSession = async () => {
      const token = tokenManager.get();
      const savedUser = tokenManager.getUser();

      if (token && savedUser) {
        try {
          // Verify token is still valid by fetching current user
          const response = await authAPI.me() as any;
          
          if (response.success && response.data?.user) {
            const apiUser = response.data.user;
            
            // Only restore if user is a tenant user (has tenantId)
            const userTenantId = apiUser.tenantId || apiUser.tenant_id;
            if (userTenantId) {
              // Transform to TenantUser
              const user: TenantUser = {
                id: apiUser.id,
                email: apiUser.email,
                name: apiUser.name,
                role: apiUser.role_name || apiUser.role,
                role_name: apiUser.role_name,
                tenantId: userTenantId,
                permissions: apiUser.permissions || [],
                requirePasswordChange: apiUser.requirePasswordChange || apiUser.require_password_change === 1 || apiUser.require_password_change === true
              } as TenantUser;
              
              setCurrentUser(user);
              setTenantId(userTenantId);
              setLastActivityTime(Date.now());
              tokenManager.saveUser(user); // Update localStorage with latest data
              console.log('✅ Tenant session restored from token');
            } else {
              // Not a tenant user (probably ROOT_ADMIN)
              console.log('ℹ️ User is not a tenant user, clearing token');
              tokenManager.remove();
            }
          } else {
            // Token invalid, clear everything
            console.log('⚠️ Invalid token response, clearing');
            tokenManager.remove();
          }
        } catch (error: any) {
          console.error('Failed to restore session:', error);
          
          // Only clear token if it's a 401 (unauthorized)
          // For network errors or server errors, keep the token and use cached user
          if (error.message?.includes('401') || error.message?.includes('Session expirée')) {
            console.log('🚫 Token expired, clearing');
            tokenManager.remove();
          } else {
            // Use cached user data for offline/network error scenarios
            console.log('⚠️ Network error, using cached user data');
            const userTenantId = savedUser.tenantId || savedUser.tenant_id;
            if (userTenantId) {
              setCurrentUser(savedUser);
              setTenantId(userTenantId);
              setLastActivityTime(Date.now());
              console.log('✅ Session restored from cache (offline mode)');
            }
          }
        }
      }
      setIsLoading(false);
    };

    restoreSession();
  }, []);

  // Auto-refresh user permissions when window gains focus
  useEffect(() => {
    if (!currentUser || !tenantId) return;

    const refreshPermissions = async () => {
      try {
        const response = await authAPI.me() as any;
        if (response.success && response.data?.user) {
          const apiUser = response.data.user;
          const userTenantId = apiUser.tenantId || apiUser.tenant_id;
          
          if (userTenantId) {
            const user: TenantUser = {
              id: apiUser.id,
              email: apiUser.email,
              name: apiUser.name,
              role: apiUser.role_name || apiUser.role,
              tenantId: userTenantId,
              permissions: apiUser.permissions || [],
              requirePasswordChange: apiUser.requirePasswordChange || apiUser.require_password_change === 1 || apiUser.require_password_change === true
            } as TenantUser;
            
            // Only update if permissions changed
            const oldPermissions = JSON.stringify(currentUser.permissions?.sort());
            const newPermissions = JSON.stringify(user.permissions?.sort());
            if (oldPermissions !== newPermissions) {
              console.log('🔄 Permissions updated!');
              console.log('   Old:', currentUser.permissions);
              console.log('   New:', user.permissions);
              setCurrentUser(user);
              tokenManager.saveUser(user);
            }
          }
        }
      } catch (error) {
        console.error('Failed to refresh permissions:', error);
      }
    };

    // Refresh permissions when window gains focus
    const handleFocus = () => {
      refreshPermissions();
    };
    
    // Refresh permissions every 60 seconds in the background
    const intervalId = setInterval(() => {
      refreshPermissions();
    }, 60000); // 60 seconds

    window.addEventListener('focus', handleFocus);

    // Initial check after 1 second
    const timeoutId = setTimeout(refreshPermissions, 1000);

    // Cleanup
    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [currentUser?.id, tenantId]); // Only re-run if user ID or tenant changes, not on every permission change

  // Track user activity and check for session timeout
  useEffect(() => {
    if (!currentUser || !tenantId) return;

    // Update activity time
    const updateActivity = () => {
      setLastActivityTime(Date.now());
    };

    // Events that count as user activity
    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    
    // Add event listeners for activity detection
    activityEvents.forEach(event => {
      window.addEventListener(event, updateActivity);
    });

    // Check for session timeout every minute
    const timeoutCheckInterval = setInterval(() => {
      const inactiveTime = Date.now() - lastActivityTime;
      
      if (inactiveTime > SESSION_TIMEOUT) {
        console.log('⏱️ Session expired after 30 minutes of inactivity');
        logout();
        alert('Votre session a expiré. Veuillez vous reconnecter.');
      }
    }, 60000); // Check every minute

    // Cleanup
    return () => {
      activityEvents.forEach(event => {
        window.removeEventListener(event, updateActivity);
      });
      clearInterval(timeoutCheckInterval);
    };
  }, [currentUser, tenantId, lastActivityTime]);

  /**
   * Login user with email, password, and optional tenant/username validation
   * @param email User email
   * @param password User password
   * @param tenantName Optional tenant name for additional validation
   * @param username Optional username for additional validation
   */
  const login = async (email: string, password: string, tenantName?: string, username?: string): Promise<LoginResult> => {
    try {
      setIsLoading(true);
      
      const response = await authAPI.login(email, password, tenantName, username) as any;
      
      if (response.success && response.data?.user) {
        const apiUser = response.data.user;
        
        // Transform snake_case to camelCase
        const user: TenantUser = {
          id: apiUser.id,
          email: apiUser.email,
          name: apiUser.name,
          role: apiUser.role_name || apiUser.role,
          tenantId: apiUser.tenant_id || apiUser.tenantId, // Support both formats
          permissions: apiUser.permissions || [],
          requirePasswordChange: apiUser.requirePasswordChange || apiUser.require_password_change === 1 || apiUser.require_password_change === true
        } as TenantUser;
        
        setCurrentUser(user);
        setTenantId(user.tenantId);
        setLastActivityTime(Date.now());
        
        console.log('✅ Login successful:', user.email);
        console.log('🔍 Token exists:', !!tokenManager.get());
        console.log('🔍 User set:', !!user);
        console.log('🔍 TenantId:', user.tenantId);
        console.log('🔍 Should be authenticated:', !!user && !!user.tenantId && !!tokenManager.get());
        
        return { 
          success: true,
          requiresPasswordChange: user.requirePasswordChange || false
        };
      } else {
        return { 
          success: false, 
          message: response.message || 'Email ou mot de passe incorrect' 
        };
      }
    } catch (error: any) {
      console.error('Login error:', error);
      return { 
        success: false, 
        message: error.message || 'Erreur de connexion' 
      };
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Logout user and clear session
   */
  const logout = async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setCurrentUser(null);
      setTenantId(null);
      tokenManager.remove();
    }
  };

  /**
   * Extend session by updating activity time
   */
  const extendSession = () => {
    setLastActivityTime(Date.now());
    console.log('✅ Session extended');
  };

  /**
   * Refresh current user data from backend
   */
  const refreshUser = async () => {
    try {
      const response = await authAPI.me() as any;
      if (response.success && response.data?.user) {
        const apiUser = response.data.user;
        const user: TenantUser = {
          id: apiUser.id,
          email: apiUser.email,
          name: apiUser.name,
          role: apiUser.role_name || apiUser.role,
          tenantId: apiUser.tenant_id || apiUser.tenantId,
          permissions: apiUser.permissions || [],
          requirePasswordChange: apiUser.requirePasswordChange || apiUser.require_password_change === 1 || apiUser.require_password_change === true
        } as TenantUser;
        setCurrentUser(user);
        setTenantId(user.tenantId);
      }
    } catch (error) {
      console.error('Refresh user error:', error);
    }
  };

  /**
   * Get user permissions (supports both DB array format and legacy bitfield)
   */
  const getUserPermissions = (): string[] => {
    if (!currentUser) return [];
    
    // New format: permissions as array of strings from database
    if (Array.isArray(currentUser.permissions)) {
      return currentUser.permissions;
    }
    
    // Legacy format: permissions as bitfield number
    if (currentUser.permissions !== undefined) {
      const permissionValue = typeof currentUser.permissions === 'number' 
        ? currentUser.permissions 
        : parseInt(currentUser.permissions as any, 10);
      
      if (!isNaN(permissionValue)) {
        return getPermissionsFromBitfield(permissionValue);
      }
    }
    
    return [];
  };

  /**
   * Check if user has a specific permission (supports both DB array format and legacy bitfield)
   */
  const hasPermission = (permission: string): boolean => {
    if (!currentUser) return false;
    
    // New format: permissions as array of strings from database
    if (Array.isArray(currentUser.permissions)) {
      // Wildcard means all permissions (ROOT_ADMIN)
      if (currentUser.permissions.includes('*')) return true;
      
      return currentUser.permissions.includes(permission);
    }
    
    // Legacy format: permissions as bitfield number
    if (currentUser.permissions !== undefined) {
      const permissionValue = typeof currentUser.permissions === 'number' 
        ? currentUser.permissions 
        : parseInt(currentUser.permissions as any, 10);
      
      if (!isNaN(permissionValue)) {
        return hasPermissionBit(permissionValue, permission);
      }
    }
    
    return false;
  };

  /**
   * Check if user has any of the provided permissions (supports both DB array format and legacy bitfield)
   */
  const hasAnyPermission = (permissions: string[]): boolean => {
    if (!currentUser) return false;
    
    // New format: permissions as array of strings from database
    if (Array.isArray(currentUser.permissions)) {
      // Wildcard means all permissions (ROOT_ADMIN)
      if (currentUser.permissions.includes('*')) return true;
      
      return permissions.some(perm => currentUser.permissions.includes(perm));
    }
    
    // Legacy format: permissions as bitfield number
    if (currentUser.permissions !== undefined) {
      const permissionValue = typeof currentUser.permissions === 'number' 
        ? currentUser.permissions 
        : parseInt(currentUser.permissions as any, 10);
      
      if (!isNaN(permissionValue)) {
        return hasAnyPermissionBit(permissionValue, permissions);
      }
    }
    
    return false;
  };

  const value: TenantAuthContextType = {
    currentUser,
    tenantId,
    login,
    logout,
    isAuthenticated: !!currentUser && !!tenantId && !!tokenManager.get(),
    isLoading,
    hasPermission,
    hasAnyPermission,
    getUserPermissions,
    lastActivityTime,
    sessionTimeout: SESSION_TIMEOUT,
    extendSession,
    refreshUser,
  };

  return (
    <TenantAuthContext.Provider value={value}>
      {children}
    </TenantAuthContext.Provider>
  );
};
