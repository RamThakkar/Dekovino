import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '@dekovino/api-client';
import { describeError, fieldError, type ErrorDescription } from '../errors/describeError';
import { passwordProblem } from '../validation/rules';
import { useSession } from './SessionProvider';

export interface SessionScreenOptions {
  /** Product name on the sign-in card, e.g. "Dekovino Admin". */
  title: string;
  /** Logo shown above the title. */
  logoSrc?: string;
  /** What the user signs in with: an email (default) or a mobile number (dealers). */
  identifier?: 'email' | 'mobile';
}

function Card({ options, heading, children }: { options: SessionScreenOptions; heading: string; children: ReactNode }): ReactNode {
  return (
    <main className="dk-session">
      <section className="dk-session-card" aria-labelledby="dk-session-heading">
        {options.logoSrc && <img className="dk-session-logo" src={options.logoSrc} alt="" />}
        <p className="dk-session-product">{options.title}</p>
        <h1 id="dk-session-heading">{heading}</h1>
        {children}
      </section>
    </main>
  );
}

function ErrorText({ error }: { error: ErrorDescription | undefined }): ReactNode {
  if (!error) {
    return null;
  }
  return (
    <div className="dk-session-error" role="alert">
      <p>{error.message}</p>
      {error.reference && <small>Reference: {error.reference}</small>}
    </div>
  );
}

function signInError(error: unknown, identifier: 'email' | 'mobile' = 'email'): ErrorDescription {
  // The API answers 401 for every failed sign-in, so nobody can probe which accounts exist.
  if (error instanceof ApiError && error.status === 401) {
    return { message: `The ${identifier === 'mobile' ? 'mobile number' : 'email'} or password is incorrect.` };
  }
  const field = fieldError(error, identifier) ?? fieldError(error, 'password');
  return field ? { message: field } : describeError(error);
}

export function SignInPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const { signIn } = useSession();
  const byMobile = options.identifier === 'mobile';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorDescription>();

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await signIn(byMobile ? { mobile: email } : email, password);
    } catch (caught) {
      setError(signInError(caught, byMobile ? 'mobile' : 'email'));
      setBusy(false);
    }
  }

  return (
    <Card options={options} heading="Sign in">
      <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          {byMobile ? 'Mobile number' : 'Email'}
          <input type={byMobile ? 'tel' : 'email'} name={byMobile ? 'mobile' : 'email'} autoComplete="username" required maxLength={256} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <ErrorText error={error} />
        <button type="submit" disabled={busy || !email.trim() || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </Card>
  );
}

export function ChangePasswordPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const { changePassword, signOut } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorDescription>();

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (next !== confirm) {
      setError({ message: 'The new passwords do not match.' });
      return;
    }
    const weak = passwordProblem(next);
    if (weak) {
      setError({ message: weak });
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await changePassword(current, next);
    } catch (caught) {
      const field = fieldError(caught, 'currentPassword') ?? fieldError(caught, 'newPassword');
      setError(field ? { message: field } : describeError(caught));
      setBusy(false);
    }
  }

  return (
    <Card options={options} heading="Set a new password">
      <p className="dk-session-text">Your password was set by someone else. Choose your own to continue.</p>
      <form className="dk-session-form" onSubmit={(event) => void submit(event)} noValidate>
        <label>
          Current password
          <input type="password" autoComplete="current-password" maxLength={128} value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label>
          New password
          <input type="password" autoComplete="new-password" maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label>
          Confirm the new password
          <input type="password" autoComplete="new-password" maxLength={128} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <ErrorText error={error} />
        <button type="submit" disabled={busy || !current || !next || !confirm}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
        <button type="button" className="dk-session-secondary" onClick={() => void signOut()}>
          Sign out
        </button>
      </form>
    </Card>
  );
}

export function SessionLoading({ options }: { options: SessionScreenOptions }): ReactNode {
  return (
    <Card options={options} heading="Signing you in">
      <p className="dk-session-text" role="status">
        One moment…
      </p>
    </Card>
  );
}

export function SessionProblem({ options, error, retry }: { options: SessionScreenOptions; error: unknown; retry: () => void }): ReactNode {
  const { signOut } = useSession();
  return (
    <Card options={options} heading="We couldn't load your account">
      <ErrorText error={describeError(error)} />
      <div className="dk-session-form">
        <button type="button" onClick={retry}>
          Try again
        </button>
        <button type="button" className="dk-session-secondary" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </Card>
  );
}

export function NoAccessPage({ options }: { options: SessionScreenOptions }): ReactNode {
  const { user, signOut } = useSession();
  return (
    <Card options={options} heading="This account can't use this app">
      <p className="dk-session-text">
        {user?.email ?? 'This account'} is signed in, but it has no access to {options.title}. Sign out and use an
        account that does.
      </p>
      <div className="dk-session-form">
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </Card>
  );
}
