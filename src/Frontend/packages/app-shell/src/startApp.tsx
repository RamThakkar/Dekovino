import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryStorage, createSessionStorage } from '@dekovino/auth';
import { AppProviders, type ThemeOptions } from './AppProviders';
import { readAppConfig, type AppEnv } from './config';
import { installScrollToErrors } from './errors/scrollToErrors';
import { installDigitsOnly } from './validation/digitsOnly';
import { registerGlobalErrorHandlers } from './observability/globalErrorHandlers';
import { atLevel, combineSinks, configureLogger, consoleSink, createLogger, logger, type LogSink } from './observability/logger';
import { createServerSink } from './observability/serverSink';
import { RequireSignIn, type SignInOptions } from './session/RequireSignIn';

export interface StartAppOptions {
  /** Short app id for logs and storage keys, e.g. `super-admin`. */
  app: string;
  /** import.meta.env */
  env: AppEnv;
  theme?: ThemeOptions;
  /** Set to require sign-in before the app shows. */
  signIn?: SignInOptions;
}

/**
 * Starts a web app: reads its settings, sends logs to the console and the server, catches
 * every uncaught error, and renders the app inside the shared providers (and the sign-in
 * gate when `signIn` is set). Each app's main.tsx is one call to this.
 */
export function startApp(options: StartAppOptions, app: ReactNode): void {
  const config = readAppConfig(options.app, options.env);
  const tokens = { access: createMemoryStorage(), refresh: createSessionStorage(`dk-${options.app}-session`) };

  const sinks: LogSink[] = [atLevel(config.consoleLevel, consoleSink)];
  if (config.serverLevel !== 'off') {
    sinks.push(
      atLevel(
        config.serverLevel,
        createServerSink({
          url: `${config.apiBaseUrl}/api/client-logs`,
          app: config.app,
          release: config.release,
          getToken: () => tokens.access.get(),
        }),
      ),
    );
  }
  configureLogger(createLogger(combineSinks(...sinks)));
  registerGlobalErrorHandlers(logger);
  installDigitsOnly();
  installScrollToErrors();

  const container = document.getElementById('root');
  if (container === null) {
    throw new Error('index.html needs an element with id "root".');
  }

  createRoot(container).render(
    <StrictMode>
      <AppProviders apiBaseUrl={config.apiBaseUrl} tokens={tokens} {...(options.theme ? { theme: options.theme } : {})}>
        {options.signIn ? <RequireSignIn options={options.signIn}>{app}</RequireSignIn> : app}
      </AppProviders>
    </StrictMode>,
  );
}
