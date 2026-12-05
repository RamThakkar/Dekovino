import { LOG_LEVELS, type LogLevel } from './observability/logger';

/** The build-time environment (Vite's import.meta.env). */
export type AppEnv = Readonly<Record<string, unknown>>;

export interface AppConfig {
  /** Short app id sent with every log entry, e.g. `super-admin`. */
  app: string;
  /** Absolute API origin. Paths already start with /api. */
  apiBaseUrl: string;
  /** Build or release label, sent with every log entry. */
  release: string;
  /** Lowest level written to the browser console. */
  consoleLevel: LogLevel;
  /** Lowest level sent to the server log, or `off`. */
  serverLevel: LogLevel | 'off';
}

/**
 * Reads the app's settings from its VITE_ variables (see each app's .env.example):
 *
 * - VITE_API_BASE_URL: the API origin. Empty means this site's own origin, where the Vite
 *   dev and preview servers forward /api to the .NET API.
 * - VITE_RELEASE: release label. Default: the Vite mode.
 * - VITE_CONSOLE_LOG_LEVEL: debug | info | warn | error. Default: debug in dev, warn in builds.
 * - VITE_SERVER_LOG_LEVEL: debug | info | warn | error | off. Default: warn.
 */
export function readAppConfig(app: string, env: AppEnv, origin: string = window.location.origin): AppConfig {
  const text = (key: string): string => (typeof env[key] === 'string' ? (env[key] as string).trim() : '');
  const isDev = env.DEV === true;

  return {
    app,
    apiBaseUrl: (text('VITE_API_BASE_URL') || origin).replace(/\/+$/, ''),
    release: text('VITE_RELEASE') || text('MODE') || 'local',
    consoleLevel: level(text('VITE_CONSOLE_LOG_LEVEL'), isDev ? 'debug' : 'warn', 'VITE_CONSOLE_LOG_LEVEL'),
    serverLevel:
      text('VITE_SERVER_LOG_LEVEL').toLowerCase() === 'off'
        ? 'off'
        : level(text('VITE_SERVER_LOG_LEVEL'), 'warn', 'VITE_SERVER_LOG_LEVEL'),
  };
}

function level(value: string, fallback: LogLevel, name: string): LogLevel {
  if (!value) {
    return fallback;
  }
  const normalized = value.toLowerCase() as LogLevel;
  if (LOG_LEVELS.includes(normalized)) {
    return normalized;
  }
  console.warn(`${name}=${value} is not one of ${LOG_LEVELS.join(', ')}; using ${fallback}.`);
  return fallback;
}
