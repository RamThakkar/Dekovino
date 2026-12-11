import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNotify } from './Notifications';

/**
 * Pops up a message when a new notification arrives while the app is open (a new order, a
 * confirmed order, a design that is ready). `items` are the newest unread notifications of the
 * signed-in person only, so nobody sees another audience's updates. What is already there when
 * the app opens does not pop up (the bell shows it). When something new arrives, open lists and
 * records are refreshed too, so the new order or status is visible without a reload. If the
 * person allowed browser notifications and the tab is in the background, one is shown as well.
 */
export function useNoticeToasts(items: readonly { id: string; text: string }[], ready: boolean): void {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (seen.current === null) {
      seen.current = new Set(items.map((item) => item.id));
      return;
    }
    const known = seen.current;
    const fresh = items.filter((item) => !known.has(item.id));
    if (fresh.length === 0) return;
    fresh.forEach((item) => known.add(item.id));
    fresh.slice(0, 3).forEach((item) => notify.info(item.text));
    if (fresh.length > 3) notify.info(`${fresh.length - 3} more new notifications.`);
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
      new Notification('Dekovino', { body: fresh[0]!.text });
    }
    void queryClient.invalidateQueries();
  }, [items, ready, notify, queryClient]);
}
