/**
 * What is uploading or working right now, for the app's waiting screen (app-shell's
 * ActivityOverlay). File uploads report here by themselves; any other slow task can be
 * wrapped in `trackActivity`. Plain module state, no React: the overlay reads it with
 * useSyncExternalStore.
 */
export interface Activity {
  id: number;
  /** What the user sees, e.g. "Uploading Gloss 2027.pdf" or "Importing 12 clients". */
  label: string;
  /** Bytes sent and the total; total is null for work without measurable progress. */
  loaded: number;
  total: number | null;
  /** Sending the file, or waiting for the server to finish. */
  phase: 'sending' | 'finishing';
  startedAt: number;
  /** Last sign of life (progress or a phase change): the overlay lets go of stalled work. */
  updatedAt: number;
  /** Stops the work (the upload is aborted), when it can be stopped. */
  cancel?: () => void;
}

let items: readonly Activity[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: readonly Activity[]) {
  items = next;
  for (const listener of listeners) listener();
}

export const activity = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot: (): readonly Activity[] => items,
  begin(label: string, total: number | null, cancel?: () => void): number {
    const id = nextId++;
    const now = Date.now();
    emit([...items, { id, label, loaded: 0, total, phase: 'sending', startedAt: now, updatedAt: now, ...(cancel ? { cancel } : {}) }]);
    return id;
  },
  update(id: number, change: Partial<Pick<Activity, 'loaded' | 'total' | 'phase' | 'label'>>): void {
    if (!items.some((item) => item.id === id)) return;
    emit(items.map((item) => (item.id === id ? { ...item, ...change, updatedAt: Date.now() } : item)));
  },
  end(id: number): void {
    if (items.some((item) => item.id === id)) emit(items.filter((item) => item.id !== id));
  },
};

/** Shows `label` on the waiting screen while `work` runs (e.g. a CSV import). */
export async function trackActivity<T>(label: string, work: () => Promise<T>): Promise<T> {
  const id = activity.begin(label, null);
  activity.update(id, { phase: 'finishing' });
  try {
    return await work();
  } finally {
    activity.end(id);
  }
}
