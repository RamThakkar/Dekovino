import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

export type ErrorCode = 400 | 401 | 403 | 404 | 408 | 409 | 429 | 500 | 502 | 503 | 504;

/** A button (onClick) or a link (href) on the error page. */
export interface ErrorAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ErrorPageProps {
  code: ErrorCode;
  /** The page's main button; each code has the client's default (try again, refresh, go home). */
  primary?: ErrorAction;
  /** Extra small actions and notes, in a quiet row under the page (sign out, "signed in as ..."). */
  secondary?: ErrorAction;
  links?: ErrorAction[];
  /** Not used by the client's design (its logo has no separate link); kept so existing callers compile. */
  home?: string;
}

/** The title of each page (tab title, frame title and screen readers). */
const headings: Record<ErrorCode, string> = {
  400: 'This went against the grain.',
  401: 'So close to home.',
  403: 'Some rooms stay private.',
  404: 'This page has moved out.',
  408: 'We waited, but it never arrived.',
  409: 'Two hands on the same piece.',
  429: 'Easy. Take a breath.',
  500: 'Something gave way on our side.',
  502: 'Lost between rooms.',
  503: "We're refinishing a few things.",
  504: 'The other side went quiet.',
};

/** What the page's button does when the app gives no action of its own. */
const defaultAction: Record<ErrorCode, () => void> = {
  400: reload, 401: home, 403: home, 404: home, 408: reload, 409: reload, 429: reload, 500: reload, 502: reload, 503: reload, 504: reload,
};

function reload() { window.location.reload(); }
function home() { window.location.assign('/'); }

function prefersDark(): boolean {
  const root = document.documentElement;
  if (root.classList.contains('dark') || document.body.classList.contains('dark') || root.dataset.theme === 'dark') return true;
  if (root.classList.contains('light') || root.dataset.theme === 'light') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Where the client's page for a code is served (static files copied to /errors/ by the site build). */
export function errorPageUrl(code: ErrorCode, dark: boolean, label?: string): string {
  const query = new URLSearchParams({ app: '1' });
  if (label) query.set('label', label);
  return `/errors/${code}-${dark ? 'dark' : 'light'}.html?${query.toString()}`;
}

/**
 * The client's full-screen error page (src/Frontend/error-pages) inside an app: shown in a frame,
 * in the app's colour. The page's main button tells the app (postMessage), which runs the action
 * it was given (sign out, try again, go to the dashboard) or the default for the code.
 */
export function ErrorPage({ code, primary, secondary, links = [] }: ErrorPageProps): ReactNode {
  const dark = prefersDark();
  const extras = [...(secondary ? [secondary] : []), ...links];
  const frame = useRef<HTMLIFrameElement>(null);
  const action = useRef(primary);
  action.current = primary;

  useEffect(() => {
    const previous = document.title;
    document.title = `${headings[code]} | Dekovino`;
    return () => { document.title = previous; };
  }, [code]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { dekovinoErrorAction?: boolean } | null;
      if (event.source !== frame.current?.contentWindow || data?.dekovinoErrorAction !== true) return;
      const current = action.current;
      if (current?.onClick) current.onClick();
      else if (current?.href !== undefined) window.location.href = current.href;
      else defaultAction[code]();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [code]);

  return (
    <div style={{ position: 'relative' }}>
      <iframe
        ref={frame}
        className="dk-error-frame"
        title={headings[code]}
        src={errorPageUrl(code, dark, primary?.label)}
        style={{ display: 'block', width: '100%', height: '100vh', minHeight: 640, border: 0 }}
      />
      {extras.length > 0 && (
        <nav aria-label="More options" style={{ position: 'absolute', left: 0, right: 0, bottom: 16, display: 'flex', flexWrap: 'wrap', gap: '4px 20px', justifyContent: 'center', fontSize: 14, color: dark ? '#A8B3AE' : '#5C6661' }}>
          {extras.map((item) => item.href !== undefined
            ? <a key={item.label} href={item.href} onClick={item.onClick} style={{ color: 'inherit' }}>{item.label}</a>
            : item.onClick
              ? <button key={item.label} type="button" onClick={item.onClick} style={{ color: 'inherit', background: 'none', border: 0, padding: 0, font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>{item.label}</button>
              : <span key={item.label}>{item.label}</span>)}
        </nav>
      )}
    </div>
  );
}

/**
 * True when the address (#something) is no page of this app: show the 404. An empty
 * address is the start page, and a "skip to content" target (an element id) isn't a page.
 */
export function isUnknownPage(isKnown: (route: string) => boolean): boolean {
  const route = window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0] ?? '';
  return route !== '' && !isKnown(route) && document.getElementById(route) === null;
}

function subscribeToAddress(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

/**
 * isUnknownPage that follows the address: the component re-renders on every hash change,
 * so the 404 goes away when the user moves on to a real page (even one whose screen state
 * didn't change, such as an unknown page falling back to the overview).
 */
export function useUnknownPage(isKnown: (route: string) => boolean): boolean {
  useSyncExternalStore(subscribeToAddress, () => window.location.hash, () => '');
  return isUnknownPage(isKnown);
}
