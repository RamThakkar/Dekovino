import { afterEach, describe, expect, it, render, screen, vi } from '@dekovino/testing';
import { ErrorPage, errorPageUrl, isUnknownPage } from './ErrorPage';

afterEach(() => { history.replaceState(null, '', '/'); document.body.innerHTML = ''; });

describe('error pages', () => {
  it('shows the client page for the code in the app colour, and runs the app action from its button', () => {
    const retry = vi.fn();
    render(<ErrorPage code={503} primary={{ label: 'Try Again', onClick: retry }} />);
    const frame = screen.getByTitle("We're refinishing a few things.") as HTMLIFrameElement;
    expect(frame.getAttribute('src')).toBe('/errors/503-light.html?app=1&label=Try+Again');
    expect(document.title).toBe("We're refinishing a few things. | Dekovino");
    window.dispatchEvent(new MessageEvent('message', { data: { dekovinoErrorAction: true }, source: frame.contentWindow }));
    expect(retry).toHaveBeenCalledOnce();
    window.dispatchEvent(new MessageEvent('message', { data: { dekovinoErrorAction: true }, source: window }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('uses the dark page when the app is dark', () => {
    document.body.classList.add('dark');
    expect(errorPageUrl(404, true)).toBe('/errors/404-dark.html?app=1');
    render(<ErrorPage code={404} />);
    expect(screen.getByTitle('This page has moved out.').getAttribute('src')).toBe('/errors/404-dark.html?app=1');
    document.body.classList.remove('dark');
  });

  it('knows an unknown page from the start page, a real page and a skip link', () => {
    const known = (route: string) => route === 'orders';
    history.replaceState(null, '', '/#nowhere');
    expect(isUnknownPage(known)).toBe(true);
    for (const hash of ['', '#orders?record=1', '#orders/2']) {
      history.replaceState(null, '', `/${hash}`);
      expect(isUnknownPage(known)).toBe(false);
    }
    document.body.innerHTML = '<main id="main"></main>';
    history.replaceState(null, '', '/#main');
    expect(isUnknownPage(known)).toBe(false);
  });
});
