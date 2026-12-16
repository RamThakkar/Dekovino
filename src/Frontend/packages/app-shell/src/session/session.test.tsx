import { describe, expect, it, http, HttpResponse, fireEvent, screen, setupMockServer, waitFor } from '@dekovino/testing';
import { fixtures, renderInApp, testApiBaseUrl as api, testSessionKey } from '../testing';
import { useSession } from './SessionProvider';
import { useSignIn } from './SessionScreens';
import type { SignInOptions } from './RequireSignIn';

const signIn: SignInOptions = {
  title: 'Dekovino Admin',
  canUse: (user) => user.permissions.some((p) => p.startsWith('SuperAdmin.')),
};

function Workspace() {
  const { user, signOut } = useSession();
  return (
    <div>
      <p>Workspace for {user?.fullName}</p>
      <button type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
}

const server = setupMockServer();

/** The API as the session sees it; returns what the test can inspect. */
function backend({ user = fixtures.user(), login = fixtures.tokens() } = {}) {
  const calls = { login: [] as unknown[], refresh: [] as unknown[], logout: [] as unknown[], meAuth: [] as (string | null)[] };
  server.use(
    http.post(`${api}/api/auth/login`, async ({ request }) => {
      const body = (await request.json()) as { email: string; password: string };
      calls.login.push(body);
      return body.password === 'right-password'
        ? HttpResponse.json(login)
        : HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 });
    }),
    http.post(`${api}/api/auth/refresh`, async ({ request }) => {
      const body = (await request.json()) as { refreshToken: string };
      calls.refresh.push(body);
      return body.refreshToken === 'saved-refresh'
        ? HttpResponse.json(fixtures.tokens({ refreshToken: 'rotated-refresh' }))
        : HttpResponse.json({ status: 401 }, { status: 401 });
    }),
    http.post(`${api}/api/auth/logout`, async ({ request }) => {
      calls.logout.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${api}/api/auth/me`, ({ request }) => {
      calls.meAuth.push(request.headers.get('authorization'));
      return HttpResponse.json(user);
    }),
  );
  return calls;
}

describe('sign-in gate', () => {
  it('asks a signed-out visitor to sign in', () => {
    backend();
    renderInApp(<Workspace />, { signIn });

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText(/Workspace for/)).not.toBeInTheDocument();
  });

  it('signs in with boxes a browser filled in without telling the page (Enter works)', async () => {
    const calls = backend();
    renderInApp(<Workspace />, { signIn });
    const set = (el: HTMLElement, value: string) =>
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
    set(screen.getByLabelText('Email'), 'admin@dekovino.local');
    set(screen.getByLabelText('Password'), 'right-password');

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!);

    expect(await screen.findByText(/Workspace for/)).toBeInTheDocument();
    expect(calls.login).toEqual([{ email: 'admin@dekovino.local', password: 'right-password' }]);
  });

  it('lets people show and hide the password they type', () => {
    backend();
    renderInApp(<Workspace />, { signIn });
    const box = screen.getByLabelText('Password');
    expect(box).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(box).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(box).toHaveAttribute('type', 'password');
  });

  it('says the email or password is wrong without saying which', async () => {
    backend();
    const { user } = renderInApp(<Workspace />, { signIn });

    await user.type(screen.getByLabelText('Email'), 'admin@dekovino.local');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect.');
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('signs in, loads the user with the new token and keeps the session for this tab', async () => {
    const tokens = fixtures.tokens();
    const calls = backend({ login: tokens });
    const { user } = renderInApp(<Workspace />, { signIn });

    await user.type(screen.getByLabelText('Email'), '  admin@dekovino.local ');
    await user.type(screen.getByLabelText('Password'), 'right-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Workspace for Platform Admin')).toBeInTheDocument();
    expect(calls.login).toEqual([{ email: 'admin@dekovino.local', password: 'right-password' }]);
    expect(calls.meAuth).toContain(`Bearer ${tokens.accessToken}`);
    expect(window.sessionStorage.getItem(testSessionKey)).toBe(tokens.refreshToken);
  });

  it('turns away an account without access to this app', async () => {
    backend({ user: fixtures.user({ email: 'alpha.admin@sample.dekovino.local', permissions: ['Client.Overview.View'] }) });
    renderInApp(<Workspace />, { signIn, accessToken: fixtures.tokens().accessToken });

    const frame = await screen.findByTitle('Some rooms stay private.');
    expect(frame.getAttribute('src')).toContain('/errors/403-');
    expect(frame.getAttribute('src')).toContain('label=Sign+In+with+Another+Account');
    expect(screen.getByText(/Signed in as alpha.admin@sample.dekovino.local/)).toBeInTheDocument();
  });

  it('keeps someone who just signed in with an account for another app on the sign-in form', async () => {
    backend({ login: fixtures.tokens(), user: fixtures.user({ email: 'alpha.admin@sample.dekovino.local', permissions: ['Client.Overview.View'] }) });
    const { user } = renderInApp(<Workspace />, { signIn });

    await user.type(screen.getByLabelText('Email'), 'alpha.admin@sample.dekovino.local');
    await user.type(screen.getByLabelText('Password'), 'right-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("This account can't open");
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByTitle('Some rooms stay private.')).not.toBeInTheDocument();
  });

  it('keeps the "not for this app" message when the browser re-fills the saved login into the rebuilt form', async () => {
    backend({ login: fixtures.tokens(), user: fixtures.user({ email: 'alpha.admin@sample.dekovino.local', permissions: ['Client.Overview.View'] }) });
    function OwnSignIn() {
      const { submit, error, clearError } = useSignIn();
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void submit(String(form.get('email')), String(form.get('password')));
          }}
          onInput={clearError}
        >
          <input aria-label="Own email" name="email" />
          <input aria-label="Own password" name="password" type="password" />
          {error && <p role="alert">{error.message}</p>}
          <button type="submit">Go</button>
        </form>
      );
    }
    const { user } = renderInApp(<Workspace />, { signIn: { ...signIn, SignInScreen: OwnSignIn } });
    await user.type(screen.getByLabelText('Own email'), 'alpha.admin@sample.dekovino.local');
    await user.type(screen.getByLabelText('Own password'), 'right-password');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("This account can't open");

    // The form was built again (empty); the browser fills the same saved login back in.
    const set = (el: HTMLElement, value: string) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
    set(screen.getByLabelText('Own email'), 'alpha.admin@sample.dekovino.local');
    fireEvent.input(screen.getByLabelText('Own email'));
    set(screen.getByLabelText('Own password'), 'right-password');
    fireEvent.input(screen.getByLabelText('Own password'));
    expect(screen.getByRole('alert')).toHaveTextContent("This account can't open");

    await user.type(screen.getByLabelText('Own password'), '2');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks for a new password before anything else when one is required', async () => {
    backend({ user: fixtures.user({ passwordChangeRequired: true }) });
    renderInApp(<Workspace />, { signIn, accessToken: fixtures.tokens().accessToken });

    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
  });

  it('changes the password and continues to the app', async () => {
    let changed = false;
    backend();
    server.use(
      http.get(`${api}/api/auth/me`, () => HttpResponse.json(fixtures.user({ passwordChangeRequired: !changed }))),
      http.post(`${api}/api/auth/change-password`, () => {
        changed = true;
        return HttpResponse.json(fixtures.tokens());
      }),
    );
    const { user } = renderInApp(<Workspace />, { signIn, accessToken: fixtures.tokens().accessToken });

    await user.type(await screen.findByLabelText('Current password'), 'Temp!Pass123');
    await user.type(screen.getByLabelText('New password'), 'Mine!Pass456');
    await user.type(screen.getByLabelText('Confirm the new password'), 'Mine!Pass456');
    await user.click(screen.getByRole('button', { name: 'Save password' }));

    expect(await screen.findByText('Workspace for Platform Admin')).toBeInTheDocument();
  });

  it('refuses a new password that does not match its confirmation', async () => {
    backend({ user: fixtures.user({ passwordChangeRequired: true }) });
    const { user } = renderInApp(<Workspace />, { signIn, accessToken: fixtures.tokens().accessToken });

    await user.type(await screen.findByLabelText('Current password'), 'Temp!Pass123');
    await user.type(screen.getByLabelText('New password'), 'Mine!Pass456');
    await user.type(screen.getByLabelText('Confirm the new password'), 'Other!Pass789');
    await user.click(screen.getByRole('button', { name: 'Save password' }));

    expect(screen.getByRole('alert')).toHaveTextContent('The new passwords do not match.');
  });
});

describe('session after a reload', () => {
  it('renews the saved session once (StrictMode runs effects twice) and rotates the token', async () => {
    const calls = backend();
    renderInApp(<Workspace />, { signIn, refreshToken: 'saved-refresh' });

    expect(await screen.findByText('Workspace for Platform Admin')).toBeInTheDocument();
    expect(calls.refresh).toEqual([{ refreshToken: 'saved-refresh' }]);
    expect(window.sessionStorage.getItem(testSessionKey)).toBe('rotated-refresh');
  });

  it('asks to sign in again when the saved session has ended', async () => {
    backend();
    renderInApp(<Workspace />, { signIn, refreshToken: 'revoked-refresh' });

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(window.sessionStorage.getItem(testSessionKey)).toBeNull();
  });
});

describe('sign-out', () => {
  it('revokes the refresh token on the server and forgets the session', async () => {
    const calls = backend();
    const { user } = renderInApp(<Workspace />, { signIn, refreshToken: 'saved-refresh' });

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(calls.logout).toEqual([{ refreshToken: 'rotated-refresh' }]);
    expect(window.sessionStorage.getItem(testSessionKey)).toBeNull();
  });

  it('signs out when the server ends the session (401 and no refresh possible)', async () => {
    backend();
    server.use(http.get(`${api}/api/auth/me`, () => HttpResponse.json({ status: 401 }, { status: 401 })));
    renderInApp(<Workspace />, { signIn, accessToken: fixtures.tokens().accessToken });

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument());
  });
});
