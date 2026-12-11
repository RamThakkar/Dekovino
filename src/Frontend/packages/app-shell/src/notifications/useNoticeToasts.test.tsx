import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, render, screen } from '@dekovino/testing';
import { NotificationsProvider } from './Notifications';
import { useNoticeToasts } from './useNoticeToasts';

type Item = { id: string; text: string };

function Probe({ items, ready }: { items: Item[]; ready: boolean }) {
  useNoticeToasts(items, ready);
  return null;
}

function app(items: Item[], ready: boolean, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <NotificationsProvider>
        <Probe items={items} ready={ready} />
      </NotificationsProvider>
    </QueryClientProvider>
  );
}

describe('useNoticeToasts', () => {
  const old: Item = { id: '1', text: 'Order request ORD-1.' };
  const fresh: Item = { id: '2', text: 'Order confirmed ORD-2.' };

  it('stays quiet for what was already there and pops up what arrives later, once', () => {
    const client = new QueryClient();
    const { rerender } = render(app([], false, client));
    rerender(app([old], true, client));
    expect(screen.queryByText('Order request ORD-1.')).not.toBeInTheDocument();

    rerender(app([fresh, old], true, client));
    expect(screen.getByText('Order confirmed ORD-2.')).toBeInTheDocument();

    rerender(app([fresh, old], true, client));
    expect(screen.getAllByText('Order confirmed ORD-2.')).toHaveLength(1);
  });

  it('does nothing until the first answer is in', () => {
    const client = new QueryClient();
    render(app([old], false, client));
    expect(screen.queryByText('Order request ORD-1.')).not.toBeInTheDocument();
  });
});
