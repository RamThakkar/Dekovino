import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { describeError } from '../errors/describeError';

export type NotificationTone = 'success' | 'error' | 'info';

export interface AppNotification {
  id: number;
  tone: NotificationTone;
  message: string;
  reference?: string;
}

export interface Notify {
  success(message: string): void;
  info(message: string): void;
  /** Shows a message for any error (an ApiError gets the platform wording and reference). */
  error(error: unknown): void;
}

// How long a notice stays before it goes by itself. Errors stay longer, to read the reference.
const VISIBLE_MS: Record<NotificationTone, number> = { success: 5000, info: 5000, error: 10000 };

const NotifyContext = createContext<Notify | undefined>(undefined);

/**
 * App-wide notices ("Client saved", "We can't reach the server"). Screens call useNotify();
 * failed changes (mutations) are announced automatically by the app's QueryClient.
 */
export function NotificationsProvider({ children }: { children: ReactNode }): ReactNode {
  const [items, setItems] = useState<AppNotification[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);

  const push = useCallback(
    (tone: NotificationTone, message: string, reference?: string) => {
      const id = nextId.current++;
      setItems((current) => [
        ...current.filter((item) => item.message !== message).slice(-3),
        { id, tone, message, ...(reference ? { reference } : {}) },
      ]);
      window.setTimeout(() => dismiss(id), VISIBLE_MS[tone]);
    },
    [dismiss],
  );

  // An error notice belongs to the screen it happened on: going back, forward or to another page removes it.
  useEffect(() => {
    const clearErrors = () => setItems((current) => (current.some((item) => item.tone === 'error') ? current.filter((item) => item.tone !== 'error') : current));
    window.addEventListener('hashchange', clearErrors);
    window.addEventListener('popstate', clearErrors);
    return () => {
      window.removeEventListener('hashchange', clearErrors);
      window.removeEventListener('popstate', clearErrors);
    };
  }, []);

  const notify = useMemo<Notify>(
    () => ({
      success: (message) => push('success', message),
      info: (message) => push('info', message),
      error: (error) => {
        const { message, reference } = typeof error === 'string' ? { message: error, reference: undefined } : describeError(error);
        push('error', message, reference);
      },
    }),
    [push],
  );

  return (
    <NotifyContext value={notify}>
      {children}
      <section className="dk-toaster" aria-label="Notifications">
        {items.map((item) => (
          <div key={item.id} className="dk-toast" data-tone={item.tone} role={item.tone === 'error' ? 'alert' : 'status'}>
            <div>
              <p>{item.message}</p>
              {item.reference && <small>Reference: {item.reference}</small>}
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
              ×
            </button>
          </div>
        ))}
      </section>
    </NotifyContext>
  );
}

export function useNotify(): Notify {
  const notify = use(NotifyContext);
  if (notify === undefined) {
    throw new Error('useNotify must be used inside the app providers (startApp).');
  }
  return notify;
}
