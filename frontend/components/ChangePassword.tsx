import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenantAuth } from '../services/TenantAuthContextAPI';
import { AlertCircle, Eye, EyeOff, Lock, CheckCircle, XCircle, ShieldCheck } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api/v1';

export const ChangePassword: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, logout, refreshUser } = useTenantAuth();
  
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  // Password validation rules
  const validatePassword = (password: string) => {
    const errors: string[] = [];
    
    if (password.length < 8) {
      errors.push('Au moins 8 caractères');
    }
    if (!/[A-Z]/.test(password)) {
      errors.push('Au moins une majuscule');
    }
    if (!/[a-z]/.test(password)) {
      errors.push('Au moins une minuscule');
    }
    if (!/[0-9]/.test(password)) {
      errors.push('Au moins un chiffre');
    }
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Au moins un caractère spécial (!@#$%^&*...)');
    }
    
    return errors;
  };

  // Password strength calculation
  const getPasswordStrength = (password: string): { score: number; label: string; color: string } => {
    let score = 0;
    
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;
    
    if (score <= 2) return { score, label: 'Faible', color: 'bg-red-500' };
    if (score <= 4) return { score, label: 'Moyen', color: 'bg-yellow-500' };
    return { score, label: 'Fort', color: 'bg-green-500' };
  };

  const validationErrors = validatePassword(newPassword);
  const isPasswordValid = validationErrors.length === 0;
  const passwordsMatch = newPassword === confirmPassword && confirmPassword !== '';
  const canSubmit = isPasswordValid && passwordsMatch && !loading && currentPassword !== '';

  const strength = getPasswordStrength(newPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!canSubmit) return;
    
    setLoading(true);
    setError('');

    try {
      // Get token from localStorage (using the correct key from tokenManager)
      const token = localStorage.getItem('lumina_auth_token');
      
      if (!token) {
        throw new Error('Token non trouvé. Veuillez vous reconnecter.');
      }

      console.log('🔑 Sending change password request with token');

      const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          currentPassword,
          newPassword
        })
      });

      const data = await response.json();

      if (!response.ok) {
        // Show detailed validation errors if available
        if (data.errors && data.errors.length > 0) {
          const errorMessages = data.errors.map((e: any) => e.message).join(', ');
          throw new Error(errorMessages);
        }
        throw new Error(data.message || 'Erreur lors du changement de mot de passe');
      }

      console.log('✅ Password changed successfully');
      setSuccess(true);
      
      // Refresh user data so requirePasswordChange is updated in context
      await refreshUser();
      
      // Wait 2 seconds to show success message, then navigate
      setTimeout(() => {
        navigate('/tenant/dashboard');
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du changement de mot de passe');
      setLoading(false);
    }
  };

  const handleCancel = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg flex-shrink-0">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-bold text-gray-900 break-words">Changement de mot de passe</h2>
            <p className="text-sm text-gray-500 truncate">{currentUser?.email}</p>
          </div>
        </div>

        {/* Alert Message */}
        <div className="mb-6 p-4 bg-amber-50 border-l-4 border-amber-400 rounded-lg">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-900">Sécurité obligatoire</p>
              <p className="text-xs text-amber-700 mt-1">
                Pour des raisons de sécurité, vous devez changer votre mot de passe par défaut avant de continuer.
              </p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Current Password Field */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Mot de passe actuel
            </label>
            <div className="relative">
              <input
                type={showCurrentPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-11 transition-all"
                placeholder="Entrez votre mot de passe actuel"
                autoFocus
                disabled={loading || success}
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                disabled={loading || success}
              >
                {showCurrentPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* New Password Field */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Nouveau mot de passe
            </label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-11 transition-all"
                placeholder="Minimum 8 caractères"
                disabled={loading || success}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                disabled={loading || success}
              >
                {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {/* Password Strength Indicator */}
            {newPassword && (
              <div className="mt-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-gray-600">Force du mot de passe</span>
                  <span className={`text-xs font-bold ${
                    strength.label === 'Fort' ? 'text-green-600' : 
                    strength.label === 'Moyen' ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {strength.label}
                  </span>
                </div>
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${strength.color} transition-all duration-300`}
                    style={{ width: `${(strength.score / 6) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* Validation Rules */}
            {newPassword && (
              <div className="mt-3 space-y-2 bg-gray-50 p-3 rounded-lg">
                {[
                  { rule: 'Au moins 8 caractères', valid: newPassword.length >= 8 },
                  { rule: 'Au moins une majuscule', valid: /[A-Z]/.test(newPassword) },
                  { rule: 'Au moins une minuscule', valid: /[a-z]/.test(newPassword) },
                  { rule: 'Au moins un chiffre', valid: /[0-9]/.test(newPassword) }
                ].map((item, index) => (
                  <div key={index} className="flex items-center gap-2 text-xs">
                    {item.valid ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-300" />
                    )}
                    <span className={item.valid ? 'text-green-700 font-medium' : 'text-gray-500'}>
                      {item.rule}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Confirm Password Field */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Confirmer le nouveau mot de passe
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent pr-11 transition-all ${
                  confirmPassword && !passwordsMatch
                    ? 'border-red-300 bg-red-50'
                    : confirmPassword && passwordsMatch
                    ? 'border-green-300 bg-green-50'
                    : 'border-gray-300'
                }`}
                placeholder="Retapez le nouveau mot de passe"
                disabled={loading || success}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                disabled={loading || success}
              >
                {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {/* Password Match Indicator */}
            {confirmPassword && (
              <div className="mt-2 flex items-center gap-2">
                {passwordsMatch ? (
                  <>
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-xs font-medium text-green-700">Les mots de passe correspondent ✓</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-red-500" />
                    <span className="text-xs font-medium text-red-700">Les mots de passe ne correspondent pas</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex gap-2 animate-shake">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
              <p className="text-sm text-red-800 font-medium">{error}</p>
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex gap-2">
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
              <p className="text-sm text-green-800 font-medium">
                ✓ Mot de passe changé avec succès ! Redirection...
              </p>
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={!canSubmit}
              className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all transform ${
                canSubmit
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl hover:scale-[1.02]'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Mise à jour...
                </span>
              ) : success ? (
                '✓ Terminé'
              ) : (
                'Changer le mot de passe'
              )}
            </button>
            
            {!success && (
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Annuler
              </button>
            )}
          </div>
        </form>

        {/* Footer Note */}
        <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100">
          <div className="flex gap-2">
            <Lock className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-medium text-blue-900">Conseil de sécurité</p>
              <p className="text-xs text-blue-700 mt-1">
                Utilisez un mot de passe unique que vous n'utilisez sur aucun autre site. 
                Envisagez d'utiliser un gestionnaire de mots de passe.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
