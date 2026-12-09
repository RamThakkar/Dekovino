import { activity, type Activity } from '@dekovino/api-client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useNotify } from '../notifications/Notifications';

/** Quick uploads (a small image) finish before the screen would flash. */
const SHOW_AFTER_MS = 400;
/** No sign of life for this long: the screen lets go, so nothing can keep the app locked. */
export const RELEASE_AFTER_MS = 45_000;

const size = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * The waiting screen while files upload (and other tracked work runs): what is happening,
 * the progress in percent, and Cancel. It never stays forever: uploads stop by themselves
 * when the connection stalls, and anything without progress for 45 seconds is let go with a
 * message. Leaving the page during an upload asks first.
 */
export function ActivityOverlay(): ReactNode {
  const items = useSyncExternalStore(activity.subscribe, activity.snapshot, activity.snapshot);
  const notify = useNotify();
  const [now, setNow] = useState(0);
  const told = useRef(new Set<number>());
  const cancelButton = useRef<HTMLButtonElement>(null);
  const busy = items.length > 0;

  // A clock only while something runs: drives the short delay and the watchdog.
  useEffect(() => {
    if (!busy) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      for (const item of activity.snapshot()) {
        if (time - item.updatedAt >= RELEASE_AFTER_MS && !told.current.has(item.id)) {
          told.current.add(item.id);
          notify.info(`${item.label} is taking longer than usual. You can keep working; check in a minute whether it finished, or try again.`);
        }
      }
    };
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [busy, notify]);

  // Closing or reloading the tab would stop the upload: the browser asks first.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const shown = items.filter((item) => now - item.startedAt >= SHOW_AFTER_MS && now - item.updatedAt < RELEASE_AFTER_MS);
  const first: Activity | undefined = shown[0];
  const hasScreen = first !== undefined;

  useEffect(() => {
    if (hasScreen) cancelButton.current?.focus({ preventScroll: true });
  }, [hasScreen]);

  if (!first) return null;
  const sending = first.phase === 'sending' && first.total !== null && first.total > 0;
  const percent = sending ? Math.min(100, Math.round((first.loaded / first.total!) * 100)) : null;
  const more = shown.length - 1;

  return (
    <div className="dk-activity" role="dialog" aria-modal="true" aria-labelledby="dk-activity-title" aria-describedby="dk-activity-status">
      <div className="dk-activity-card">
        <span className="dk-activity-spinner" aria-hidden="true" />
        <h2 id="dk-activity-title">{first.label}{more > 0 ? ` and ${more} more` : ''}</h2>
        <div
          className="dk-activity-bar"
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={100}
          {...(percent !== null ? { 'aria-valuenow': percent } : {})}
          data-indeterminate={percent === null || undefined}
        >
          <span style={percent !== null ? { width: `${percent}%` } : undefined} />
        </div>
        <p id="dk-activity-status" aria-live="polite">
          {percent !== null ? `${percent}% · ${size(first.loaded)} of ${size(first.total!)}` : first.phase === 'finishing' && first.total ? 'Finishing…' : 'Please wait…'}
        </p>
        <p className="dk-activity-hint">Please keep this page open.</p>
        {first.cancel && first.phase === 'sending' && (
          <button ref={cancelButton} type="button" onClick={() => shown.forEach((item) => item.cancel?.())}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
