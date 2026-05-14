import React, { useState, useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface SessionExpiryWarningProps {
  lastActivityTime: number;
  sessionTimeout: number;
  onExtendSession: () => void;
}

const SessionExpiryWarning: React.FC<SessionExpiryWarningProps> = ({
  lastActivityTime,
  sessionTimeout,
  onExtendSession
}) => {
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [showWarning, setShowWarning] = useState(false);

  // Warning shows when less than 1 minute remaining
  const WARNING_THRESHOLD = 60 * 1000; // 1 minute

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityTime;
      const remaining = sessionTimeout - elapsed;
      
      setTimeRemaining(remaining);

      // Show warning when less than 1 minute remaining
      if (remaining <= WARNING_THRESHOLD && remaining > 0) {
        setShowWarning(true);
      } else {
        setShowWarning(false);
      }

      // Session expired
      if (remaining <= 0) {
        setShowWarning(false);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [lastActivityTime, sessionTimeout]);

  const handleExtend = () => {
    onExtendSession();
    setShowWarning(false);
  };

  if (!showWarning || timeRemaining <= 0) {
    return null;
  }

  const seconds = Math.floor(timeRemaining / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md">
      <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-400 dark:border-amber-600 rounded-lg shadow-xl p-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-amber-100 dark:bg-amber-800 rounded-lg">
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 animate-pulse" />
          </div>
          
          <div className="flex-1">
            <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">
              Session expirant bientôt
            </h3>
            <p className="text-sm text-amber-800 dark:text-amber-200 mb-3">
              Votre session expirera dans{' '}
              <span className="font-bold text-amber-900 dark:text-amber-100">
                {minutes > 0 ? `${minutes}:${remainingSeconds.toString().padStart(2, '0')}` : `${remainingSeconds}s`}
              </span>
              {' '}en raison d'inactivité.
            </p>
            
            <button
              onClick={handleExtend}
              className="w-full px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors"
            >
              Rester connecté
            </button>
          </div>

          <button
            onClick={() => setShowWarning(false)}
            className="text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="mt-3 h-2 bg-amber-200 dark:bg-amber-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-600 dark:bg-amber-500 transition-all duration-1000 ease-linear"
            style={{ width: `${(timeRemaining / WARNING_THRESHOLD) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default SessionExpiryWarning;
