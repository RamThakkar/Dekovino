/// <reference path="./assets.d.ts" />
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import art403 from '../../../../error-pages/assets/403-illustration.jpg';
import art404 from '../../../../error-pages/assets/404-illustration.jpg';
import art500 from '../../../../error-pages/assets/500-illustration.jpg';
import art503 from '../../../../error-pages/assets/503-illustration.jpg';
import logo from '../../../../error-pages/assets/logo.png';
import './error-page.css';

export type ErrorCode = 403 | 404 | 500 | 503;

/** A button (onClick) or a link (href) on the error page. */
export interface ErrorAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ErrorPageProps {
  code: ErrorCode;
  /** The main button; each code has the client's default. */
  primary?: ErrorAction;
  secondary?: ErrorAction;
  /** The small links under the buttons (none: hidden). */
  links?: ErrorAction[];
  /** Where the logo goes (default: this app's start page). */
  home?: string;
}

// The client's design (src/Frontend/error-pages): text, picture and layout for each code.
const designs: Record<ErrorCode, { title: string; pill: string; heading: string; lead: [string, string]; art: string; vars: Record<string, string> }> = {
  403: {
    title: 'Access denied',
    pill: '403 — ACCESS DENIED',
    heading: 'This door is locked.',
    lead: ['You don’t have the key to access this section. This area is reserved for', 'authorized architects, trade partners, and distributors.'],
    art: art403,
    vars: {
      '--page-bg': '#f8f7f3', '--code-y': '164px', '--code-size': '12.5px', '--code-color': '#5f8571', '--art-y': '341px', '--art-w': '522px',
      '--pill-y': '520px', '--pill-h': '26px', '--pill-bg': '#e4e6d1', '--pill-border': '#e4e6d1', '--pill-color': '#4a5136', '--pill-weight': '600',
      '--pill-size': '11.5px', '--pill-ls': '.04em', '--pill-px': '12px', '--h1-y': '565px', '--h1-font': "'Playfair Display', Georgia, serif",
      '--h1-weight': '700', '--h1-size': '34px', '--h1-color': '#0d0d0d', '--h1-ls': '0', '--lead-y': '613px', '--lead-size': '12.7px',
      '--lead-lh': '19px', '--lead-color': '#1f1f1f', '--btn-y': '672px', '--btn-h': '35px', '--btn-size': '11.5px', '--btn-bg': '#185037',
      '--btn-bg-hover': '#11402b', '--btn-px': '16px', '--icon': '1.45em', '--btn-gap': '11px', '--links-y': '741px', '--links-size': '10.2px',
      '--links-gap': '12px',
    },
  },
  404: {
    title: 'Page not found',
    pill: '404 — PAGE NOT FOUND',
    heading: 'Looks like you opened the wrong door.',
    lead: ['The door panel, catalogue, or finish you are searching for can’t be found.', 'Let’s guide you back to our finish collection.'],
    art: art404,
    vars: {
      '--page-bg': '#f8f8f3', '--code-y': '163px', '--art-y': '330px', '--art-w': '644px', '--pill-y': '502px', '--h1-y': '548px',
      '--btn-px': '13px', '--lead-y': '593px', '--btn-y': '658px', '--links-y': '721px',
    },
  },
  500: {
    title: 'Internal server error',
    pill: '500 — INTERNAL SERVER ERROR',
    heading: 'Oops—a hinge came loose.',
    lead: ['Something went wrong on our end in the workshop. Our team is already', 'tightening the screws to get things swinging smoothly again.'],
    art: art500,
    vars: {
      '--page-bg': '#faf9f5', '--code-y': '167px', '--art-y': '338px', '--art-w': '497px', '--pill-y': '504px', '--h1-y': '551px',
      '--h1-size': '41px', '--lead-y': '601px', '--btn-y': '662px', '--btn-h': '38px', '--links-y': '723px', '--links-gap': '12px',
    },
  },
  503: {
    title: 'Under maintenance',
    pill: '503 — UNDER MAINTENANCE',
    heading: 'Applying a fresh coat of laminate.',
    lead: ['Our digital showroom is temporarily undergoing maintenance while we', 'update our finish catalogues and door panel collections.'],
    art: art503,
    vars: {
      '--page-bg': '#f9f8f4', '--code-y': '169px', '--art-y': '325px', '--art-w': '454px', '--pill-y': '479px', '--pill-h': '27px',
      '--pill-size': '13.4px', '--pill-px': '13px', '--h1-y': '528px', '--h1-font': "'Source Serif 4', Georgia, serif", '--h1-size': '39.3px',
      '--h1-ls': '-0.005em', '--lead-y': '584px', '--lead-size': '15.4px', '--lead-lh': '23px', '--btn-y': '652px', '--btn-h': '40px',
      '--btn-size': '15.5px', '--btn-gap': '17px', '--links-y': '723px', '--links-size': '12.8px',
    },
  },
};

const reload = () => window.location.reload();
const defaults: Record<ErrorCode, { primary: ErrorAction; secondary?: ErrorAction }> = {
  403: { primary: { label: 'Back to Homepage', href: './' } },
  404: { primary: { label: 'Back to Homepage', href: './' } },
  500: { primary: { label: 'Refresh Page', onClick: reload } },
  503: { primary: { label: 'Check Again', onClick: reload } },
};

const svg = (path: ReactNode, width = 2) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
);
const icons: Partial<Record<ErrorCode, { node: ReactNode; before: boolean }>> = {
  403: { node: svg(<><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" /><path d="M12 14.5v2" /></>, 1.8), before: true },
  404: { node: svg(<path d="M5 12h14M13 6l6 6-6 6" />), before: false },
  500: { node: svg(<><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v5h-5" /></>), before: false },
};

const FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Newsreader:opsz,wght@6..72,600;6..72,700&family=Playfair+Display:wght@700;800&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap';

function Action({ action, kind, icon }: { action: ErrorAction; kind: 'primary' | 'outline'; icon?: { node: ReactNode; before: boolean } | undefined }) {
  const className = `dk-error-btn dk-error-btn-${kind}`;
  const content = <>{icon?.before && icon.node}{action.label}{icon && !icon.before && icon.node}</>;
  return action.href !== undefined
    ? <a className={className} href={action.href} onClick={action.onClick}>{content}</a>
    : <button className={className} type="button" onClick={action.onClick}>{content}</button>;
}

/**
 * The client's full-screen error page (403, 404, 500, 503) inside an app. The 1360 × 765
 * design is scaled to the window; on phones and portrait screens it is stacked instead.
 */
export function ErrorPage({ code, primary, secondary, links = [], home = './' }: ErrorPageProps): ReactNode {
  const design = designs[code];
  const stage = useRef<HTMLElement>(null);
  const first = primary ?? defaults[code].primary;
  const second = secondary ?? defaults[code].secondary;

  // The design's fonts, once per page.
  useEffect(() => {
    if (document.querySelector('link[data-dk-error-fonts]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONTS;
    link.dataset.dkErrorFonts = '';
    document.head.append(link);
  }, []);

  // Scales the stage so the whole design fits the window (assets/fit.js in the HTML pages).
  useLayoutEffect(() => {
    const fit = () => stage.current?.style.setProperty('--fit', String(Math.min(window.innerWidth / 1360, window.innerHeight / 765)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = `${design.title} | Dekovino`;
    return () => { document.title = previous; };
  }, [design.title]);

  return (
    <div className="dk-error" style={design.vars as CSSProperties}>
      <div className="dk-error-viewport">
        <section ref={stage} className="dk-error-stage" aria-labelledby="dk-error-heading">
          <a className="dk-error-logo" href={home} aria-label="Dekovino home"><img src={logo} alt="Dekovino" /></a>
          <p className="dk-error-code">ERROR CODE: {code}</p>
          <div className="dk-error-art"><img src={design.art} alt="" /></div>
          <p className="dk-error-pill">{design.pill}</p>
          <h1 id="dk-error-heading" className="dk-error-title">{design.heading}</h1>
          <p className="dk-error-lead">{design.lead[0]}<br />{design.lead[1]}</p>
          <div className="dk-error-actions">
            <Action action={first} kind="primary" icon={icons[code]} />
            {second && <Action action={second} kind="outline" />}
          </div>
          {links.length > 0 && (
            <nav className="dk-error-links" aria-label="Helpful links">
              {links.map((link) => link.href !== undefined
                ? <a key={link.label} href={link.href} onClick={link.onClick}>{link.label}</a>
                : link.onClick ? <button key={link.label} type="button" onClick={link.onClick}>{link.label}</button>
                : <span key={link.label}>{link.label}</span>)}
            </nav>
          )}
        </section>
      </div>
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
