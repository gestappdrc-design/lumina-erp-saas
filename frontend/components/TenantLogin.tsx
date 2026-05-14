import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { authAPI, tokenManager } from '../services/api';
import { sessionManager } from '../utils/sessionManager';
import { Building2, Lock, User, Mail, AlertCircle, LogIn, Loader2, ShieldCheck, Zap, BarChart3, Globe, Shield, CheckCircle2, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { GestAppFooter } from './GestAppFooter';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../i18n/LanguageContext';

interface TenantLoginProps {
  onAdminLogin?: () => void;
}

const TenantLogin: React.FC<TenantLoginProps> = ({ onAdminLogin }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { login, isAuthenticated, currentUser } = useTenantAuth();
  
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [loginAttempted, setLoginAttempted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  console.log('🔄 TenantLogin render:', { 
    isLoading, 
    isAuthenticated, 
    currentUser: currentUser?.email,
    formData: { email: formData.email, password: formData.password ? '***' : '' }
  });

  // Check if user is already logged in OR just logged in
  useEffect(() => {
    if (isAuthenticated && currentUser) {
      // Check if password change is required
      if (currentUser.requirePasswordChange) {
        console.log('🔐 Password change required, redirecting to change password');
        navigate('/tenant/change-password', { replace: true });
      } else {
        // User is logged in, redirect to dashboard
        console.log('✅ User authenticated, redirecting to dashboard');
        navigate('/tenant/dashboard', { replace: true });
      }
    }
  }, [isAuthenticated, currentUser, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    console.log('🚀 handleSubmit CALLED!', { email: formData.email });
    e.preventDefault();
    setError('');

    // Validation
    if (!formData.email.trim() || !formData.password) {
      console.log('❌ Validation failed: missing fields');
      setError('Email and password are required');
      return;
    }

    if (!formData.email.includes('@')) {
      console.log('❌ Validation failed: invalid email format');
      setError('Invalid email address');
      return;
    }

    console.log('✅ Validation passed, setting loading state...');
    setIsLoading(true);
    console.log('🔐 Unified Login - Attempting login for:', formData.email);

    try {
      // Call API directly so we can inspect the role BEFORE populating tenant context
      const response: any = await authAPI.login(formData.email, formData.password);

      if (!response?.success || !response?.data?.user) {
        setError(response?.message || 'Incorrect credentials or inactive account');
        setIsLoading(false);
        return;
      }

      const apiUser = response.data.user;
      const userTenantId = apiUser.tenant_id || apiUser.tenantId;
      const role = apiUser.role_name || apiUser.role;

      // Persist JWT token
      if (response.data.token) {
        tokenManager.set(response.data.token);
      }

      // Super admin (no tenant attached) → admin workspace
      if (!userTenantId && (role === 'ROOT_ADMIN' || role === 'ADMIN')) {
        console.log('🔐 Super admin detected, routing to /admin');
        sessionManager.setAdminSession({
          email: apiUser.email,
          role,
          name: apiUser.name,
          loginTime: new Date().toISOString(),
        });
        localStorage.setItem('lumina_auth', 'true');
        if (onAdminLogin) onAdminLogin();
        navigate('/admin', { replace: true });
        return;
      }

      // Regular tenant user → populate TenantAuthContext via its own login()
      const result = await login(formData.email, formData.password);

      if (result.success) {
        console.log('✅ Tenant login successful, waiting for state update...');
        setLoginAttempted(true);
        setIsLoading(false);
      } else {
        console.log('❌ Tenant login failed:', result.message);
        setError(result.message || 'Incorrect credentials or inactive account');
        setIsLoading(false);
      }
    } catch (err) {
      setError('An error occurred during login');
      console.error('❌ Login error:', err);
      setIsLoading(false);
    }
  };

  const handleChange = (field: string, value: string) => {
    console.log(`📝 Field changed: ${field} = ${value}`);
    setFormData(prev => ({ ...prev, [field]: value }));
    setError(''); // Clear error on input change
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 flex flex-col items-center justify-center p-4">
      {/* Top-right language switcher */}
      <div className="fixed top-4 right-4 z-20">
        <LanguageToggle variant="pill" />
      </div>
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        
        {/* Left Side - Description with Animations */}
        <div className="hidden lg:block space-y-8">
          {/* Hero Section with Fade-in Animation */}
          <div className="animate-in fade-in slide-in-from-left duration-700">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full text-sm font-medium mb-6 animate-bounce">
              <Zap size={16} />
              {t('login.admin.heroBadge')}
            </div>
            <h1 className="text-5xl font-bold text-gray-900 dark:text-white mb-4 leading-tight">
              {t('login.admin.heroTitle1')}<br />
              <span className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent animate-gradient">
                {t('login.admin.heroTitle2')}
              </span>
            </h1>
            <p className="text-lg text-gray-600 dark:text-gray-300 leading-relaxed">
              {t('login.admin.heroSubtitle')}
            </p>
          </div>

          {/* Features Grid with Staggered Animation */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 hover:shadow-2xl hover:scale-105 transition-all duration-300 animate-in fade-in slide-in-from-bottom delay-100">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-blue-200 dark:from-blue-900/30 dark:to-blue-800/30 rounded-xl flex items-center justify-center mb-4 animate-pulse">
                <BarChart3 className="text-blue-600 dark:text-blue-400" size={24} />
              </div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('login.admin.feature.management.title')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('login.admin.feature.management.desc')}
              </p>
            </div>

            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 hover:shadow-2xl hover:scale-105 transition-all duration-300 animate-in fade-in slide-in-from-bottom delay-200">
              <div className="w-12 h-12 bg-gradient-to-br from-purple-100 to-purple-200 dark:from-purple-900/30 dark:to-purple-800/30 rounded-xl flex items-center justify-center mb-4 animate-pulse delay-100">
                <Globe className="text-purple-600 dark:text-purple-400" size={24} />
              </div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('login.admin.feature.multiTenant.title')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('login.admin.feature.multiTenant.desc')}
              </p>
            </div>

            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 hover:shadow-2xl hover:scale-105 transition-all duration-300 animate-in fade-in slide-in-from-bottom delay-300">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-100 to-emerald-200 dark:from-emerald-900/30 dark:to-emerald-800/30 rounded-xl flex items-center justify-center mb-4 animate-pulse delay-200">
                <Zap className="text-emerald-600 dark:text-emerald-400" size={24} />
              </div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('login.admin.feature.realTime.title')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('login.admin.feature.realTime.desc')}
              </p>
            </div>

            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 hover:shadow-2xl hover:scale-105 transition-all duration-300 animate-in fade-in slide-in-from-bottom delay-400">
              <div className="w-12 h-12 bg-gradient-to-br from-red-100 to-red-200 dark:from-red-900/30 dark:to-red-800/30 rounded-xl flex items-center justify-center mb-4 animate-pulse delay-300">
                <Shield className="text-red-600 dark:text-red-400" size={24} />
              </div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{t('login.admin.feature.secure.title')}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {t('login.admin.feature.secure.desc')}
              </p>
            </div>
          </div>

          {/* Stats with Counter Animation */}
          <div className="flex gap-8 animate-in fade-in slide-in-from-bottom delay-500">
            <div className="group">
              <div className="text-4xl font-bold text-blue-600 dark:text-blue-400 mb-1 group-hover:scale-110 transition-transform">99.9%</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">{t('login.admin.stats.uptime')}</div>
            </div>
            <div className="group">
              <div className="text-4xl font-bold text-purple-600 dark:text-purple-400 mb-1 group-hover:scale-110 transition-transform">24/7</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">{t('login.admin.stats.support')}</div>
            </div>
            <div className="group">
              <div className="text-4xl font-bold text-emerald-600 dark:text-emerald-400 mb-1 group-hover:scale-110 transition-transform">100%</div>
              <div className="text-sm text-gray-600 dark:text-gray-400">{t('login.admin.stats.cloud')}</div>
            </div>
          </div>
        </div>

        {/* Right Side - Login Form with Slide Animation */}
        <div className="w-full max-w-md mx-auto lg:mx-0 animate-in fade-in zoom-in duration-500">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {/* Header with Gradient */}
            <div className="bg-gradient-to-r from-primary-600 via-purple-600 to-pink-600 p-8 text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
              <div className="relative z-10 flex flex-col items-center">
                <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center text-primary-600 shadow-lg mb-4 animate-bounce">
                  <Building2 size={32} />
                </div>
                <h1 className="text-2xl font-bold text-white">{t('login.admin.title')}</h1>
                <p className="text-white/90 text-sm mt-1">{t('login.tenant.subtitle')}</p>
              </div>
            </div>

            {/* Form */}
            <div className="p-8">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Error Alert */}
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 flex items-start gap-3 animate-in shake">
                    <AlertCircle size={20} className="text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-red-800 dark:text-red-200">
                        Login Error
                      </p>
                      <p className="text-sm text-red-600 dark:text-red-300 mt-1">
                        {error}
                      </p>
                    </div>
                  </div>
                )}

                {/* Email Field */}
                <div className="group">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('login.tenant.email')}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Mail size={18} className="text-gray-400 group-focus-within:text-primary-500 transition-colors" />
                    </div>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 transition-all"
                      placeholder="your.email@company.com"
                      disabled={isLoading}
                      autoComplete="email"
                      autoFocus
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div className="group">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('login.tenant.password')}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Lock size={18} className="text-gray-400 group-focus-within:text-primary-500 transition-colors" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => handleChange('password', e.target.value)}
                      className="w-full pl-10 pr-11 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 transition-all"
                      placeholder="••••••••"
                      disabled={isLoading}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      tabIndex={-1}
                      disabled={isLoading}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-primary-500 transition-colors focus:outline-none disabled:opacity-50"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {/* Submit Button with Gradient & Hover Effect */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-gradient-to-r from-primary-600 via-purple-600 to-pink-600 text-white py-3 px-4 rounded-lg font-medium hover:shadow-lg hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      {t('login.tenant.signingIn')}
                    </>
                  ) : (
                    <>
                      <LogIn size={20} />
                      {t('login.tenant.signIn')}
                      <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>
              </form>

              {/* Forgot password link */}
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:underline transition-colors"
                >
                  {t('login.tenant.forgot')}
                </button>
              </div>

              {/* Help Text */}
              <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                  {t('login.tenant.help')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <p className="mt-8 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 mx-auto animate-in fade-in delay-700">
        <CheckCircle2 size={16} className="text-emerald-500" /> {t('footer.secureEnv')}
      </p>

      <GestAppFooter />

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        initialEmail={formData.email}
      />
    </div>
  );
};

export default TenantLogin;
