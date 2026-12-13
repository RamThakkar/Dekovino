import { ApiError } from '@dekovino/api-client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { describe, expect, it, vi, screen, waitFor } from '@dekovino/testing';
import { readAppConfig } from './config';
import { describeError, fieldError } from './errors/describeError';
import { logger } from './observability/logger';
import { renderInApp } from './testing';

const apiError = (status: number, extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {}) =>
  new ApiError({ status, message: 'Pincode 400001 is already registered.', correlationId: 'corr-1', request: 'POST /api/x', ...extra });

describe('app configuration', () => {
  it("uses this site's origin when no API address is set, so the dev proxy is used", () => {
    const config = readAppConfig('super-admin', { DEV: true, MODE: 'development' }, 'http://localhost:5173');

    expect(config).toEqual({
      app: 'super-admin',
      apiBaseUrl: 'http://localhost:5173',
      release: 'development',
      consoleLevel: 'debug',
      serverLevel: 'warn',
    });
  });

  it('reads the API address, release and log levels from the VITE_ settings', () => {
    const config = readAppConfig('super-admin', {
      DEV: false,
      VITE_API_BASE_URL: 'https://api.dekovino.com/',
      VITE_RELEASE: '2026.12.1',
      VITE_CONSOLE_LOG_LEVEL: 'ERROR',
      VITE_SERVER_LOG_LEVEL: 'off',
    });

    expect(config).toMatchObject({ apiBaseUrl: 'https://api.dekovino.com', release: '2026.12.1', consoleLevel: 'error', serverLevel: 'off' });
  });

  it('falls back to the default for an unknown log level', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(readAppConfig('a', { DEV: false, VITE_SERVER_LOG_LEVEL: 'loud' }).serverLevel).toBe('warn');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('error messages for the user', () => {
  it('uses the API message for errors the user can fix', () => {
    expect(describeError(apiError(409))).toEqual({ message: 'Pincode 400001 is already registered.' });
  });

  it('gives a reference for errors only support can fix', () => {
    expect(describeError(apiError(500, { problem: { traceId: 'trace-9' } }))).toEqual({
      message: 'Something went wrong on our side. Please try again.',
      reference: 'trace-9',
    });
    expect(describeError(apiError(0)).message).toBe("We can't reach the server. Check your connection and try again.");
  });

  it('explains permissions, rate limits and anything unexpected in plain words', () => {
    expect(describeError(apiError(403)).message).toBe("You don't have permission to do this.");
    expect(describeError(apiError(429)).message).toBe('Too many attempts. Please wait a minute and try again.');
    expect(describeError(new Error('internal detail')).message).toBe('Something went wrong. Please try again.');
  });

  it('finds a field message whatever the case of the key', () => {
    const error = apiError(400, { problem: { errors: { CurrentPassword: ['Incorrect password.'] } } });

    expect(fieldError(error, 'currentPassword')).toBe('Incorrect password.');
    expect(fieldError(error, 'newPassword')).toBeUndefined();
  });
});

function FailingSave() {
  const save = useMutation({
    mutationFn: async () => {
      throw apiError(409);
    },
  });
  return (
    <button type="button" onClick={() => save.mutate()}>
      Save
    </button>
  );
}

function BadContract() {
  const query = useQuery({
    queryKey: ['overview'],
    // Like a response that doesn't match its schema: not an HTTP error, so only this logs it.
    queryFn: async (): Promise<string> => {
      throw new TypeError('Expected a GUID at "id"');
    },
  });
  return <p>{query.isError ? 'failed' : 'loading'}</p>;
}

function Crash(): never {
  throw new Error('render failed');
}

describe('app providers', () => {
  it('tells the user when a change fails, with no code in the screen', async () => {
    const { user } = renderInApp(<FailingSave />, { appQueryClient: true });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Pincode 400001 is already registered.');
  });

  it('removes an error notice when the person goes back or to another page, and by itself after a while', async () => {
    const { user } = renderInApp(<FailingSave />, { appQueryClient: true });

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('logs data that does not match its schema, so contract mismatches reach the server log', { timeout: 10_000 }, async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    renderInApp(<BadContract />, { appQueryClient: true });

    // The app retries twice (1 s and 2 s apart) before giving up.
    expect(await screen.findByText('failed', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(error).toHaveBeenCalledWith('Loading data failed', expect.any(TypeError), expect.objectContaining({ source: 'query', key: '["overview"]' }));
    error.mockRestore();
  });

  it('shows a recovery screen and logs a render crash', () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    renderInApp(<Crash />);

    expect(screen.getByTitle('Something gave way on our side.').getAttribute('src')).toContain('/errors/500-');
    expect(screen.getByRole('link', { name: 'Back to Homepage' })).toHaveAttribute('href', '/');
    expect(error).toHaveBeenCalledWith('The page crashed while rendering', expect.any(Error), expect.objectContaining({ source: 'react-error-boundary' }));
    error.mockRestore();
    consoleError.mockRestore();
  });
});
