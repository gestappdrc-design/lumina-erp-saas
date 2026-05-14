import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail, ArrowRight, CheckCircle2, ShieldCheck, Loader2, Users, Zap, BarChart3, Globe, Shield, Eye, EyeOff } from 'lucide-react';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { GestAppFooter } from './GestAppFooter';
import { LanguageToggle } from './LanguageToggle';
import { useLanguage } from '../i18n/LanguageContext';
import { authAPI, tokenManager } from '../services/api';
import { sessionManager } from '../utils/sessionManager';

interface LoginProps {
  onLogin: () => void;
}

export const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [error, setError] = useState('');

  // Force a clean login: landing on /admin-login always clears any stale
  // admin session so the user must re-enter credentials.
  useEffect(() => {
    try {
      sessionManager.clearAdminSession();
      tokenManager.remove();
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('lumina_auth');
      }
      console.log('🔓 Admin login page mounted — stale session cleared');
    } catch (e) {
      console.warn('Failed to clear stale admin session:', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    console.log('🔐 Admin Login - Attempting login for:', email);

    try {
      // Call backend API for authentication
      const response: any = await authAPI.login(email, password);
      
      console.log('🔍 Admin Login - API response:', response);

      if (response.success && response.data?.user) {
        const user = response.data.user;
        
        // Only allow ROOT_ADMIN or ADMIN roles
        if (user.role === 'ROOT_ADMIN' || user.role === 'ADMIN') {
          // 🔥 CRITICAL: Store JWT token for API authentication
          if (response.data.token) {
            tokenManager.set(response.data.token);
            console.log('✅ JWT token saved for admin:', user.email);
          } else {
            console.error('❌ No JWT token in response!');
          }
          
          // Store admin session with expiration management
          try {
            sessionManager.setAdminSession({
              email: user.email,
              role: user.role,
              name: user.name,
              loginTime: new Date().toISOString()
            });
            localStorage.setItem('lumina_auth', 'true');
            console.log('✅ Admin session saved with expiration tracking');
          } catch (e) {
            console.error('Failed to save admin session:', e);
          }
          
          console.log('✅ Admin login successful:', user.email);
          onLogin();
          
          // Navigate to admin dashboard
          console.log('🔀 Navigating to /admin...');
          navigate('/admin');
        } else {
          setError(t('login.admin.error.denied'));
          setIsLoading(false);
        }
      } else {
        setError(t('login.admin.error.invalid'));
        setIsLoading(false);
      }
    } catch (err: any) {
      console.error('❌ Admin login error:', err);
      setError(t('login.admin.error.generic'));
      setIsLoading(false);
    }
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
        </div> {/* Close description section */}

        {/* Right Side - Login Form with Slide Animation */}
        <div className="w-full max-w-md mx-auto lg:mx-0 animate-in fade-in zoom-in duration-500">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {/* Header with Gradient */}
            <div className="bg-gradient-to-r from-primary-600 via-purple-600 to-pink-600 p-8 text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
              <div className="relative z-10 flex flex-col items-center">
                <div className="w-16 h-16 bg-white rounded-xl flex items-center justify-center text-primary-600 shadow-lg mb-4 animate-bounce">
                   <span className="text-3xl font-bold">L</span>
                </div>
                <h1 className="text-2xl font-bold text-white">{t('login.admin.title')}</h1>
                <p className="text-white/90 text-sm mt-1">{t('login.admin.subtitle')}</p>
              </div>
            </div>

            {/* Form */}
            <div className="p-8">
              {/* Admin Login Notice */}
              <div className="mb-6 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                <div className="flex items-start gap-2">
                  <ShieldCheck size={18} className="text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                      {t('login.admin.notice.title')}
                    </p>
                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                      {t('login.admin.notice.desc')} <button onClick={() => navigate('/')} className="font-bold underline hover:text-blue-900 dark:hover:text-blue-100">{t('login.admin.notice.link')}</button>.
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-6">
                <div className="group">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('login.admin.email')}</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={18} />
                    <input 
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                      placeholder="name@company.com"
                      required
                    />
                  </div>
                </div>

                <div className="group">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{t('login.admin.password')}</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={18} />
                    <input 
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none transition-all"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-primary-500 transition-colors focus:outline-none"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm rounded-lg flex items-center gap-2 animate-in shake">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                    {error}
                  </div>
                )}

                <button 
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-gradient-to-r from-primary-600 via-purple-600 to-pink-600 hover:shadow-lg hover:scale-105 text-white font-medium py-2.5 rounded-lg transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isLoading ? <Loader2 size={20} className="animate-spin" /> : <span>{t('login.admin.signIn')}</span>}
                  {!isLoading && <ArrowRight size={18} />}
                </button>
              </form>

              {/* Forgot password link */}
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:underline transition-colors"
                >
                  {t('login.admin.forgot')}
                </button>
              </div>

              {/* Tenant Login Link */}
              <div className="mt-8 pt-6 border-t border-gray-100 dark:border-gray-700">
                <div className="p-4 bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-emerald-900/20 dark:to-blue-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:shadow-md transition-all">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-10 h-10 bg-emerald-100 dark:bg-emerald-900/50 rounded-lg flex items-center justify-center">
                      <Users size={20} className="text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-1">
                        {t('login.admin.companyUser')}
                      </h4>
                      <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">
                        {t('login.admin.companyUserDesc')}
                      </p>
                      <button
                        onClick={() => navigate('/')}
                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 hover:scale-105 text-white text-xs font-medium rounded-lg transition-all"
                      >
                        <Building2 size={14} />
                        {t('login.admin.companyLogin')}
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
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
        initialEmail={email}
      />
    </div>
  );
};