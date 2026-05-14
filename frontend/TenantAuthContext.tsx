import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { TenantUser, TenantRole } from './types';
import { authAPI, tenantsAPI, usersAPI, rolesAPI, tokenManager } from './services/api';

interface LoginResult {
  success: boolean;
  requiresPasswordChange?: boolean;
  message?: string;
}

interface TenantAuthContextType {
  currentUser: TenantUser | null;
  tenantId: string | null;
  login: (tenantName: string, username: string, email: string, password: string) => Promise<LoginResult>;
  logout: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
  updateLastLogin: () => void;
  requiresPasswordChange: boolean;
  changePassword: (newPassword: string) => Promise<boolean>;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  getUserPermissions: () => string[];
  getTenantUsers: () => TenantUser[];
  lastActivityTime: number;
  sessionTimeout: number;
  extendSession: () => void;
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
  const [requiresPasswordChange, setRequiresPasswordChange] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [lastActivityTime, setLastActivityTime] = useState<number>(Date.now());
  const [userPermissions, setUserPermissions] = useState<string[]>([]);

  // Session timeout: 30 minutes of inactivity
  const SESSION_TIMEOUT = 30 * 60 * 1000;

  // 🔄 Restore session from token on mount
  useEffect(() => {
    const restoreSession = async () => {
      const token = tokenManager.get();
      const savedSession = localStorage.getItem('tenant_session');
      
      if (!token || !savedSession) {
        setIsLoading(false);
        return;
      }

      try {
        const session = JSON.parse(savedSession);
        
        // Check session expiry
        const sessionTime = session.lastActivityTime || session.loginTime;
        const sessionAge = Date.now() - new Date(sessionTime).getTime();
        
        if (sessionAge > SESSION_TIMEOUT) {
          console.log('⏱️ Session expired due to inactivity');
          localStorage.removeItem('tenant_session');
          tokenManager.remove();
          setIsLoading(false);
          return;
        }
        
        // Restore user state
        setCurrentUser(session.user);
        setTenantId(session.tenantId);
        setLastActivityTime(Date.now());
        setRequiresPasswordChange(session.requiresPasswordChange || false);
        
        // Restore permissions from session
        if (Array.isArray(session.permissions)) {
          setUserPermissions(session.permissions);
          console.log(`🔐 Restored ${session.permissions.length} permissions from session`);
        }
        
        console.log('✅ Tenant session restored from token');
      } catch (error) {
        console.error('❌ Failed to restore tenant session:', error);
        localStorage.removeItem('tenant_session');
        tokenManager.remove();
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  // 🔄 Track user activity and check for session timeout
  useEffect(() => {
    if (!currentUser || !tenantId) return;

    const activityHandler = () => {
      setLastActivityTime(Date.now());
    };

    // Listen for user activity
    window.addEventListener('mousedown', activityHandler);
    window.addEventListener('keydown', activityHandler);
    window.addEventListener('scroll', activityHandler);
    window.addEventListener('touchstart', activityHandler);

    // Check for timeout every minute
    const timeoutCheckInterval = setInterval(() => {
      const inactiveTime = Date.now() - lastActivityTime;
      if (inactiveTime > SESSION_TIMEOUT) {
        console.log('⏱️ Session timeout - logging out');
        logout();
      }
    }, 60000); // Check every minute

    return () => {
      window.removeEventListener('mousedown', activityHandler);
      window.removeEventListener('keydown', activityHandler);
      window.removeEventListener('scroll', activityHandler);
      window.removeEventListener('touchstart', activityHandler);
      clearInterval(timeoutCheckInterval);
    };
  }, [currentUser, tenantId, lastActivityTime]);

  // 🚀 LOGIN using backend API (NO localStorage data)
  const login = async (tenantName: string, username: string, email: string, password: string): Promise<LoginResult> => {
    try {
      console.log('🔐 Attempting login via API:', { tenantName, username, email });
      
      // Call backend authentication API
      const response = await authAPI.login({ 
        email, 
        password,
        tenantName 
      });

      console.log('📡 Login API response:', response);

      if (!response || !response.success) {
        return { 
          success: false, 
          message: response?.message || 'Authentication failed' 
        };
      }

      const { token, user, tenant } = response.data;

      // Store JWT token
      tokenManager.set(token);

      // Map user to TenantUser type
      const authenticatedUser: TenantUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role_name || user.role || 'User',
        status: user.is_active ? 'Active' : 'Inactive',
        lastLogin: new Date().toISOString(),
        requiresPasswordChange: user.requires_password_change || false
      };

      // Load permissions from API response
      const apiPermissions: string[] = Array.isArray(user.permissions) ? user.permissions : [];
      setUserPermissions(apiPermissions);
      console.log(`🔐 Loaded ${apiPermissions.length} permissions from login response`);

      // Set authenticated state
      setCurrentUser(authenticatedUser);
      setTenantId(tenant.id);
      setLastActivityTime(Date.now());
      setRequiresPasswordChange(authenticatedUser.requiresPasswordChange);

      // Save session to localStorage (only session state, not data)
      const session = {
        user: authenticatedUser,
        tenantId: tenant.id,
        requiresPasswordChange: authenticatedUser.requiresPasswordChange,
        permissions: apiPermissions,
        loginTime: new Date().toISOString(),
        lastActivityTime: new Date().toISOString()
      };
      localStorage.setItem('tenant_session', JSON.stringify(session));

      console.log('✅ Login successful');
      
      return { 
        success: true, 
        requiresPasswordChange: authenticatedUser.requiresPasswordChange 
      };
    } catch (error: any) {
      console.error('❌ Login error:', error);
      return { 
        success: false, 
        message: error.message || 'Network error' 
      };
    }
  };

  // 🚪 LOGOUT
  const logout = () => {
    try {
      authAPI.logout(); // Call backend logout (optional)
    } catch (error) {
      console.error('Logout API error:', error);
    }
    
    // Clear all state
    setCurrentUser(null);
    setTenantId(null);
    setRequiresPasswordChange(false);
    setUserPermissions([]);
    tokenManager.remove();
    localStorage.removeItem('tenant_session');
    console.log('👋 Logged out successfully');
  };

  // 🔐 CHANGE PASSWORD
  const changePassword = async (newPassword: string): Promise<boolean> => {
    if (!currentUser || !tenantId) return false;

    try {
      // Call backend API to change password
      await authAPI.changePassword({ 
        userId: currentUser.id,
        newPassword 
      });

      // Update local state
      const updatedUser = { ...currentUser, requiresPasswordChange: false };
      setCurrentUser(updatedUser);
      setRequiresPasswordChange(false);

      // Update session
      const session = JSON.parse(localStorage.getItem('tenant_session') || '{}');
      session.user = updatedUser;
      session.requiresPasswordChange = false;
      localStorage.setItem('tenant_session', JSON.stringify(session));

      console.log('✅ Password changed successfully');
      return true;
    } catch (error) {
      console.error('❌ Error changing password:', error);
      return false;
    }
  };

  // 📊 GET USER PERMISSIONS (should be loaded from API)
  const getUserPermissions = (): string[] => {
    if (!currentUser || !tenantId) {
      return [];
    }

    // Admin role has ALL permissions
    if (currentUser.role === 'Admin') {
      return ['*'];
    }

    // Return cached permissions
    return userPermissions;
  };

  // 🔒 CHECK SINGLE PERMISSION
  const hasPermission = (permission: string): boolean => {
    const permissions = getUserPermissions();
    
    // Wildcard grants all permissions
    if (permissions.includes('*')) {
      return true;
    }
    
    return permissions.includes(permission);
  };

  // 🔒 CHECK ANY OF MULTIPLE PERMISSIONS (OR logic)
  const hasAnyPermission = (permissions: string[]): boolean => {
    return permissions.some(p => hasPermission(p));
  };

  // 👥 GET TENANT USERS (deprecated - use usersAPI.list() directly)
  const getTenantUsers = (): TenantUser[] => {
    console.warn('⚠️ getTenantUsers is deprecated - use usersAPI.list() directly');
    return [];
  };

  // ⏰ UPDATE LAST LOGIN
  const updateLastLogin = () => {
    if (!currentUser) return;
    
    const updatedUser = { ...currentUser, lastLogin: new Date().toISOString() };
    setCurrentUser(updatedUser);
    
    const session = JSON.parse(localStorage.getItem('tenant_session') || '{}');
    session.user = updatedUser;
    localStorage.setItem('tenant_session', JSON.stringify(session));
  };

  // ⏱️ EXTEND SESSION
  const extendSession = () => {
    setLastActivityTime(Date.now());
    const session = JSON.parse(localStorage.getItem('tenant_session') || '{}');
    session.lastActivityTime = new Date().toISOString();
    localStorage.setItem('tenant_session', JSON.stringify(session));
  };

  const value: TenantAuthContextType = {
    currentUser,
    tenantId,
    login,
    logout,
    isAuthenticated: !!currentUser && !!tenantId,
    isLoading,
    updateLastLogin,
    requiresPasswordChange,
    changePassword,
    hasPermission,
    hasAnyPermission,
    getUserPermissions,
    getTenantUsers,
    lastActivityTime,
    sessionTimeout: SESSION_TIMEOUT,
    extendSession,
  };

  return (
    <TenantAuthContext.Provider value={value}>
      {children}
    </TenantAuthContext.Provider>
  );
};
