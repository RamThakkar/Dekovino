// Start-up
export { startApp, type StartAppOptions } from './startApp';
export { AppProviders, type AppProvidersProps, type ThemeOptions } from './AppProviders';
export { readAppConfig, type AppConfig, type AppEnv } from './config';

// Server data
export { useApi } from './api/ApiProvider';
export type { Apis } from './api/apis';
export { QueryState, type QueryStateProps } from './components/QueryState';

// Session
export { useSession, type Session, type SessionStatus } from './session/SessionProvider';
export { RequireSignIn, type SignInOptions } from './session/RequireSignIn';
export { ChangePasswordDialog, useSignIn } from './session/SessionScreens';

// Errors, notices and logging
export { describeError, fieldError, formError, type ErrorDescription } from './errors/describeError';
export { useNotify, type Notify } from './notifications/Notifications';
export { useClearOnChange, useTransient } from './notifications/useTransient';
export { useNoticeToasts } from './notifications/useNoticeToasts';
export { logger, type Logger, type LogLevel, type LogEntry, type LogSink } from './observability/logger';
export { ErrorBoundary } from './observability/ErrorBoundary';

// Lists: search as you type and paging
export {
  DEFAULT_PAGE_SIZE, SEARCH_DELAY_MS, SEARCH_MAX_LENGTH, useDebouncedValue, useListPage,
  type ListPage, type ListPageOptions,
} from './lists/useListPage';

// Input rules (mirror the API's validators)
export {
  FILE_RULES, MAX_AMOUNT, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PASSWORD_RULE,
  fileProblem, isEmail, isGstin, isIndianMobile, isMoney, isPhone, isPincode, isTodayOrLater, passwordProblem,
  type FileRule,
} from './validation/rules';
export { cleanDigits, installDigitsOnly } from './validation/digitsOnly';
export { GST_STATES, guessGstState, gstStateCode, gstStateName } from './validation/gst-states';

// The client's error pages (403, 404, 500, 503) inside the apps
export { ErrorPage, errorPageUrl, isUnknownPage, useUnknownPage, type ErrorAction, type ErrorCode, type ErrorPageProps } from './errors/ErrorPage';

// Theme
export { ThemeProvider, useTheme, type Theme } from './theme/ThemeProvider';
