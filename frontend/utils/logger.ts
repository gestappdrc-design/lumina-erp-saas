/**
 * Production-safe logger.
 * In production builds (import.meta.env.PROD), only warnings and errors are emitted.
 * In development, all log levels are forwarded to the native console.
 *
 * Usage: import { logger } from '@/utils/logger'; logger.log(...);
 *
 * Additionally, this module silences noisy console.log/debug/info calls
 * in production when imported once at app bootstrap.
 */

const isDev = typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV === true;

export const logger = {
  log: (...args: unknown[]) => { if (isDev) console.log(...args); },
  debug: (...args: unknown[]) => { if (isDev) console.debug(...args); },
  info: (...args: unknown[]) => { if (isDev) console.info(...args); },
  warn: (...args: unknown[]) => console.warn(...args),
  error: (...args: unknown[]) => console.error(...args),
};

// Globally silence noisy console output in production bundles.
if (!isDev && typeof window !== 'undefined') {
  const noop = () => {};
  // Keep warn/error to preserve signal for issues in production.
  console.log = noop;
  console.debug = noop;
  console.info = noop;
}
