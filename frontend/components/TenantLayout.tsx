import React, { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { useData } from '../DataContext';
import { Layout } from './Layout';
import SessionExpiryWarning from './SessionExpiryWarning';

/**
 * TenantLayout wraps the main application layout for tenant users.
 * - Checks if user is authenticated
 * - Sets activeTenantId for data filtering
 * - Redirects to login if not authenticated
 */
const TenantLayout: React.FC = () => {
  const { 
    isAuthenticated, 
    isLoading, 
    tenantId, 
    currentUser,
    lastActivityTime,
    sessionTimeout,
    extendSession
  } = useTenantAuth();
  const { setActiveTenantId } = useData();

  // Debug logging
  console.log('🏠 TenantLayout render:', {
    isLoading,
    isAuthenticated,
    currentUser: currentUser?.email,
    tenantId
  });

  // Set active tenant ID for data filtering
  useEffect(() => {
    if (isAuthenticated && tenantId) {
      console.log('✅ Setting active tenant ID:', tenantId);
      setActiveTenantId(tenantId);
    } else {
      console.log('⏸️ Clearing active tenant ID');
      setActiveTenantId(null);
    }
  }, [isAuthenticated, tenantId, setActiveTenantId]);

  // Show loading state while checking authentication
  if (isLoading) {
    console.log('⏳ TenantLayout: Still loading...');
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Chargement...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated || !currentUser) {
    console.log('❌ TenantLayout: Not authenticated, redirecting to login');
    return <Navigate to="/login" replace />;
  }

  console.log('✅ TenantLayout: Rendering layout for', currentUser.email);

  // Dummy logout function (actual logout is handled in Layout via TenantAuthContext)
  const dummyLogout = () => {
    // This is handled in Layout.tsx using tenantLogout from TenantAuthContext
  };

  // Render the main layout with tenant-filtered data
  return (
    <>
      <Layout onLogout={dummyLogout}>
        <Outlet />
      </Layout>
      
      {/* Session Expiry Warning */}
      <SessionExpiryWarning
        lastActivityTime={lastActivityTime}
        sessionTimeout={sessionTimeout}
        onExtendSession={extendSession}
      />
    </>
  );
};

export default TenantLayout;
