import { activity, createFilesApi, HttpClient, UploadCancelled } from '@dekovino/api-client';
import { act, afterEach, describe, expect, it, http, HttpResponse, screen, setupMockServer, vi, waitFor } from '@dekovino/testing';
import { describeError } from '../errors/describeError';
import { renderInApp, testApiBaseUrl as api } from '../testing';
import { RELEASE_AFTER_MS } from './ActivityOverlay';

const server = setupMockServer();
const ticket = { uploadKey: 'tmp/e-catalogue/1', url: `${api}/api/files/local/token`, method: 'PUT', headers: {}, expiresAtUtc: '2099-01-01T00:00:00Z', maxBytes: 10_485_760 };
const pdf = () => new File([new Uint8Array(2048)], 'Gloss 2027.pdf', { type: 'application/pdf' });
const files = (stallMs = 30_000) => createFilesApi(new HttpClient({ baseUrl: api }), { stallMs });

afterEach(() => {
  vi.useRealTimers();
  for (const item of activity.snapshot()) activity.end(item.id);
});

describe('file uploads', () => {
  it('sends the file and returns the upload key; the waiting screen list is empty again', async () => {
    server.use(
      http.post(`${api}/api/files/uploads`, () => HttpResponse.json(ticket)),
      http.put(`${api}/api/files/local/token`, () => new HttpResponse(null, { status: 204 })),
    );
    const upload = files().upload('e-catalogue', pdf());
    expect(activity.snapshot().map((item) => item.label)).toEqual(['Uploading Gloss 2027.pdf']);
    await expect(upload).resolves.toBe('tmp/e-catalogue/1');
    expect(activity.snapshot()).toEqual([]);
  });

  it('gives up when the upload makes no progress, with a message that says so', async () => {
    server.use(
      http.post(`${api}/api/files/uploads`, () => HttpResponse.json(ticket)),
      http.put(`${api}/api/files/local/token`, () => new Promise<never>(() => undefined)),
    );
    const failed = await files(1000).upload('e-catalogue', pdf()).catch((error: unknown) => error);
    expect(describeError(failed).message).toBe('The upload stopped: no progress for 1 second. Check the internet connection and try again.');
    expect(activity.snapshot()).toEqual([]);
  });

  it('stops when the waiting screen cancels it', async () => {
    server.use(
      http.post(`${api}/api/files/uploads`, () => HttpResponse.json(ticket)),
      http.put(`${api}/api/files/local/token`, () => new Promise<never>(() => undefined)),
    );
    const upload = files().upload('e-catalogue', pdf()).catch((error: unknown) => error);
    await waitFor(() => expect(activity.snapshot()[0]?.cancel).toBeDefined());
    await new Promise((resolve) => setTimeout(resolve, 50));
    activity.snapshot()[0]!.cancel!();
    const error = await upload;
    expect(error).toBeInstanceOf(UploadCancelled);
    expect(describeError(error).message).toBe('The upload was cancelled.');
    expect(activity.snapshot()).toEqual([]);
  });
});

describe('the waiting screen', () => {
  it('shows tracked work with its progress, then goes when it ends', async () => {
    renderInApp(<p>Screen</p>);
    const id = activity.begin('Uploading Gloss 2027.pdf', 4_194_304, () => undefined);
    activity.update(id, { loaded: 1_048_576 });
    const dialog = await screen.findByRole('dialog', { name: 'Uploading Gloss 2027.pdf' });
    expect(dialog).toHaveTextContent('25% · 1.0 MB of 4.0 MB');
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    act(() => activity.end(id));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Cancel stops the work', async () => {
    const cancel = vi.fn();
    const { user } = renderInApp(<p>Screen</p>);
    activity.begin('Uploading room.jpg', 1000, cancel);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('lets go of work that shows no sign of life, and says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderInApp(<p>Screen</p>);
    act(() => { activity.begin('Importing 12 clients', null); });
    expect(await screen.findByRole('dialog', { name: 'Importing 12 clients' })).toHaveTextContent('Please wait…');
    await act(async () => { await vi.advanceTimersByTimeAsync(RELEASE_AFTER_MS + 500); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText(/Importing 12 clients is taking longer than usual/)).toBeInTheDocument();
  });
});
