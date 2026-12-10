import { afterEach, describe, expect, it, render, screen, userEvent, vi } from '@dekovino/testing';
import { ErrorPage, isUnknownPage } from './ErrorPage';

afterEach(() => { history.replaceState(null, '', '/'); document.body.innerHTML = ''; });

describe('error pages', () => {
  it('shows the client design for the code, with its actions and links', async () => {
    const retry = vi.fn();
    render(<ErrorPage code={503} primary={{ label: 'Try Again', onClick: retry }} links={[{ label: 'Contact Support', href: '#help' }]} />);
    expect(screen.getByRole('heading', { name: 'Applying a fresh coat of laminate.' })).toBeInTheDocument();
    expect(screen.getByText('ERROR CODE: 503')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact Support' })).toHaveAttribute('href', '#help');
    expect(document.title).toBe('Under maintenance | Dekovino');
    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(retry).toHaveBeenCalledOnce();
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
