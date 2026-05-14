/**
 * Session Manager
 * Gère les sessions avec expiration automatique
 */

const SESSION_TIMEOUT = 8 * 60 * 60 * 1000; // 8 heures en millisecondes
const INACTIVITY_TIMEOUT = 30 * 60 * 1000; // 30 minutes d'inactivité

export const sessionManager = {
  /**
   * Sauvegarde une session admin (expire à la fermeture du navigateur)
   */
  setAdminSession: (data: any) => {
    const session = {
      ...data,
      createdAt: Date.now(),
      lastActivity: Date.now()
    };
    
    // Utiliser sessionStorage pour expirer à la fermeture du navigateur
    sessionStorage.setItem('lumina_admin_session', JSON.stringify(session));
    
    // Garder aussi en localStorage pour compatibilité mais avec timestamp
    localStorage.setItem('lumina_admin_session_backup', JSON.stringify(session));
  },

  /**
   * Récupère la session admin
   */
  getAdminSession: () => {
    try {
      // Priorité à sessionStorage
      let sessionData = sessionStorage.getItem('lumina_admin_session');
      
      // Fallback sur localStorage si sessionStorage vide
      if (!sessionData) {
        sessionData = localStorage.getItem('lumina_admin_session_backup');
      }
      
      if (!sessionData) return null;
      
      const session = JSON.parse(sessionData);
      
      // Vérifier l'expiration de la session
      if (!session.createdAt || !session.lastActivity) {
        sessionManager.clearAdminSession();
        return null;
      }
      
      const now = Date.now();
      const sessionAge = now - session.createdAt;
      const inactivityTime = now - session.lastActivity;
      
      // Session expirée (plus de 8h)
      if (sessionAge > SESSION_TIMEOUT) {
        console.log('🔒 Session expirée (timeout absolu)');
        sessionManager.clearAdminSession();
        return null;
      }
      
      // Inactivité trop longue (plus de 30 min)
      if (inactivityTime > INACTIVITY_TIMEOUT) {
        console.log('🔒 Session expirée (inactivité)');
        sessionManager.clearAdminSession();
        return null;
      }
      
      // Mettre à jour lastActivity
      session.lastActivity = now;
      sessionStorage.setItem('lumina_admin_session', JSON.stringify(session));
      localStorage.setItem('lumina_admin_session_backup', JSON.stringify(session));
      
      return session;
    } catch (e) {
      console.error('Error getting admin session:', e);
      return null;
    }
  },

  /**
   * Supprime la session admin
   */
  clearAdminSession: () => {
    sessionStorage.removeItem('lumina_admin_session');
    localStorage.removeItem('lumina_admin_session');
    localStorage.removeItem('lumina_admin_session_backup');
    localStorage.removeItem('lumina_auth');
  },

  /**
   * Vérifie si la session admin est valide
   */
  isAdminSessionValid: () => {
    return sessionManager.getAdminSession() !== null;
  },

  /**
   * Met à jour l'activité de la session
   */
  updateActivity: () => {
    const session = sessionManager.getAdminSession();
    if (session) {
      session.lastActivity = Date.now();
      sessionStorage.setItem('lumina_admin_session', JSON.stringify(session));
      localStorage.setItem('lumina_admin_session_backup', JSON.stringify(session));
    }
  }
};

/**
 * Vérifie si un token JWT est expiré
 */
export const isTokenExpired = (token: string): boolean => {
  try {
    // Décoder le token sans vérifier la signature (juste pour lire l'expiration)
    const payload = JSON.parse(atob(token.split('.')[1]));
    
    if (!payload.exp) {
      return false; // Pas d'expiration définie
    }
    
    // exp est en secondes, Date.now() en millisecondes
    const expirationTime = payload.exp * 1000;
    const now = Date.now();
    
    return now >= expirationTime;
  } catch (e) {
    console.error('Error checking token expiration:', e);
    return true; // En cas d'erreur, considérer comme expiré
  }
};

/**
 * Obtient le temps restant avant expiration du token (en millisecondes)
 */
export const getTokenTimeRemaining = (token: string): number => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    
    if (!payload.exp) {
      return Infinity; // Pas d'expiration
    }
    
    const expirationTime = payload.exp * 1000;
    const now = Date.now();
    
    return Math.max(0, expirationTime - now);
  } catch (e) {
    return 0;
  }
};
